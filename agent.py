"""
agent.py - IT Support Ticket Triage Agent (Terminal CLI + Shared Logic).

Uses the trained TF-IDF + Calibrated Linear SVM model (model.joblib) to:
1. Validate user input (length and known-vocabulary guards).
2. Classify IT support tickets across 8 categories with a 60% confidence gate.
3. Assign priority (High / Medium / Low) using transparent keyword rules.
4. Return 3 safe troubleshooting steps per category (or escalate unclear inputs).
5. Optionally enrich guidance via the configured AI Brain (Ollama / Gemini / Claude).

Commands: 'brain' or 'exit'.
"""

import os
import re
import sys

import joblib

from brain import BrainError, ask_brain
from settings_store import SettingsStore

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "model.joblib")
CONFIDENCE_THRESHOLD = 0.60
MIN_WORDS = 3
MIN_CHARS = 10
MIN_KNOWN_WORDS = 2

# Simple keyword rules for IT ticket priority (checked with word boundaries).
HIGH_PRIORITY_KEYWORDS = [
    "server down",
    "data loss",
    "locked out",
    "cannot login",
    "cant login",
    "unable to work",
    "stopped working",
    "outage",
    "urgent",
    "critical",
    "emergency",
    "production",
    "down",
    "crash",
    "crashed",
    "security",
    "breach",
    "hacked",
    "ransomware",
    "malware",
    "virus",
    "phishing",
    "blacklisted",
    "fraud",
    "asap",
    "immediately",
]

MEDIUM_PRIORITY_KEYWORDS = [
    "not working",
    "error",
    "failed",
    "failing",
    "fail",
    "broken",
    "slow",
    "missing",
    "denied",
    "expired",
    "expire",
    "full",
    "password",
    "reset",
    "issue",
    "problem",
    "disconnect",
    "timeout",
    "stuck",
    "warning",
    "freeze",
    "freezing",
    "unable",
    "cannot",
    "cant",
]

# 3 safe troubleshooting steps for each of the 8 IT ticket categories.
TROUBLESHOOTING_STEPS = {
    "Access": [
        "Verify your username and check that Caps Lock is turned off before retrying login.",
        "Use the official self-service password reset portal or clear browser cache and cookies.",
        "Confirm which specific app or folder you need access to and submit manager approval if required.",
    ],
    "Administrative rights": [
        "Check whether the task can be completed using standard user permissions first.",
        "Document the exact application name, business reason, and duration needed for elevated access.",
        "Submit a formal privileged-access request with manager approval; do not share admin credentials.",
    ],
    "HR Support": [
        "Double-check your employee details, dates, and leave/timesheet entries in the HR portal.",
        "Review the internal HR FAQ or policy guide for common payroll, leave, and onboarding questions.",
        "Gather any supporting documents (without posting sensitive data in chat) for the HR team.",
    ],
    "Hardware": [
        "Check that all power cables, adapters, and monitor/USB connections are firmly plugged in.",
        "Save any open work and restart the device once to clear temporary hardware glitches.",
        "Note the asset tag, device model, and any error light/sound so IT can inspect or replace it.",
    ],
    "Internal Project": [
        "Confirm you are opening the correct project workspace, environment, or report ID.",
        "Refresh the page or sign out and back in to sync recent project updates.",
        "Share the project name, task/ticket ID, and a brief description of the discrepancy with the project owner.",
    ],
    "Miscellaneous": [
        "Write down the exact error message, affected tool, and the time the issue first started.",
        "Try restarting the application or testing on another browser or network if possible.",
        "Avoid clicking suspicious links or attachments; forward suspicious emails to IT security for review.",
    ],
    "Purchase": [
        "Check the existing IT asset/software catalog to see if an approved item is already available.",
        "Prepare required details: item name, quantity, cost estimate, business justification, and cost center.",
        "Confirm budget/manager approval before placing or forwarding the quotation to procurement.",
    ],
    "Storage": [
        "Empty your recycle bin/deleted items folder and remove unnecessary temporary or duplicate files.",
        "Check your current mailbox or shared-drive quota and archive old large files to approved storage.",
        "Do not delete shared team files without checking with the folder owner first.",
    ],
}


def clean_text(text: str) -> str:
    """Apply the same preprocessing used during model training."""
    text = str(text).lower()
    text = re.sub(r"[^a-z\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def get_vocabulary(model) -> set:
    """Extract the TF-IDF vocabulary from the calibrated pipeline."""
    try:
        vectorizer = model.calibrated_classifiers_[0].estimator.named_steps["tfidf"]
        return set(vectorizer.vocabulary_.keys())
    except (AttributeError, IndexError, KeyError):
        return set()


def find_matched_keywords(text: str, keywords: list) -> list:
    """Return keywords that match as whole words/phrases in cleaned text."""
    matched = []
    for kw in keywords:
        pattern = rf"\b{re.escape(kw)}\b"
        if re.search(pattern, text):
            matched.append(kw)
    return matched


def determine_priority(cleaned_text: str) -> tuple:
    """Assign High / Medium / Low priority using simple keyword rules."""
    high_hits = find_matched_keywords(cleaned_text, HIGH_PRIORITY_KEYWORDS)
    if high_hits:
        return "High", f"Matched urgent/critical keyword(s): {', '.join(high_hits[:3])}"

    medium_hits = find_matched_keywords(cleaned_text, MEDIUM_PRIORITY_KEYWORDS)
    if medium_hits:
        return "Medium", f"Matched issue/service keyword(s): {', '.join(medium_hits[:3])}"

    return "Low", "No urgent or error keywords detected (routine request)."


def analyze_incident_structured(raw_text: str, model, vocabulary: set) -> dict:
    """
    Classify an IT support ticket using the trained ML classifier with
    input validation and a 60% confidence escalation gate.
    """
    cleaned = clean_text(raw_text)
    words = cleaned.split()

    if len(words) < MIN_WORDS or len(cleaned) < MIN_CHARS:
        return {
            "mode": "escalate",
            "escalate": True,
            "reason": "Input is too short or unclear. Please describe your IT issue in more detail.",
        }

    if vocabulary:
        known_words = [w for w in words if w in vocabulary]
        if len(known_words) < MIN_KNOWN_WORDS:
            return {
                "mode": "escalate",
                "escalate": True,
                "reason": "Input is unclear (too few recognizable IT support terms).",
            }

    probs = model.predict_proba([cleaned])[0]
    best_idx = probs.argmax()
    confidence = float(probs[best_idx])
    category = str(model.classes_[best_idx])

    if confidence < CONFIDENCE_THRESHOLD:
        return {
            "mode": "escalate",
            "escalate": True,
            "reason": (
                f"Confidence is below {int(CONFIDENCE_THRESHOLD * 100)}% "
                f"(highest score was {confidence * 100:.1f}%). Not guessing a category."
            ),
        }

    priority, reason = determine_priority(cleaned)
    steps = TROUBLESHOOTING_STEPS.get(category, TROUBLESHOOTING_STEPS["Miscellaneous"])

    return {
        "mode": "it",
        "escalate": False,
        "category": category,
        "confidence": round(confidence * 100, 1),
        "priority": priority,
        "severity": priority,
        "reason": reason,
        "steps": steps,
    }


def print_result(result: dict) -> None:
    if result.get("escalate"):
        print("\nDecision : Escalate to human IT support")
        print(f"Reason   : {result['reason']}")
        return

    print(f"\n[IT SUPPORT] Category: {result['category']}")
    print(f"Confidence : {result['confidence']:.1f}%")
    print(f"Priority   : {result['priority']} ({result['reason']})")
    print("Safe Troubleshooting Steps:")
    for i, step in enumerate(result["steps"], start=1):
        print(f"  {i}. {step}")

    if result.get("ai_advice"):
        print(f"\nAI Guidance ({result.get('ai_provider')}:{result.get('ai_model')}):")
        print(f"  {result['ai_advice']}")
    elif result.get("brain_error"):
        print(f"\nAI Brain note: {result['brain_error']}")


def main() -> None:
    if not os.path.exists(MODEL_PATH):
        print(f"ERROR: '{MODEL_PATH}' not found.")
        print("Please run 'python train.py' first to train and save the model.")
        sys.exit(1)

    model = joblib.load(MODEL_PATH)
    vocabulary = get_vocabulary(model)
    store = SettingsStore()

    print("=" * 60)
    print("   IT Support Ticket Triage Agent (ML + Optional AI Brain)")
    print("=" * 60)
    print(f"Active AI Brain: {store.settings['brain']['provider']}")
    print("Describe any IT support issue to classify, prioritize, and troubleshoot.")
    print("Commands: 'brain' or 'exit'.")

    while True:
        try:
            user_input = input("\nDescribe IT issue > ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nGoodbye!")
            break

        cmd = user_input.lower()
        if cmd == "exit":
            print("Closing IT Support Agent. Goodbye!")
            break
        if cmd == "brain":
            b = store.settings["brain"]
            print(
                f"Provider: {b['provider']} | Tone: {store.settings['tone']} | "
                f"Length: {store.settings['answerLength']}"
            )
            continue

        result = analyze_incident_structured(user_input, model, vocabulary)
        provider = store.settings["brain"]["provider"]
        if provider != "none":
            try:
                reply = ask_brain(
                    store.settings,
                    store.get_key(provider),
                    [{"role": "user", "content": user_input}],
                    context=result,
                )
                result["ai_advice"] = reply["text"]
                result["ai_provider"] = reply["provider"]
                result["ai_model"] = reply["model"]
            except BrainError as err:
                result["brain_error"] = str(err)
        print_result(result)


if __name__ == "__main__":
    main()
