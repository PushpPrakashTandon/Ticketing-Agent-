"""
brain.py - Multi-provider AI Brain layer for the IT Support Ticket Triage Agent.

Inspired by bob/src/ai.js:
- Supports 4 modes:
  - none   : Offline built-in ML triage only (no API key needed)
  - ollama : Local LLM on your PC (http://127.0.0.1:11434)
  - gemini : Google Gemini API with retry + backup model failover
  - claude : Anthropic Claude API with retry + clean error messages
- Uses ONLY Python's standard library (urllib) — zero extra dependencies!
- Strips <think>...</think> blocks from local reasoning models (like Ollama).
- Maps HTTP 401/403/404/429/5xx to friendly BrainError messages.
"""

import json
import random
import re
import time
import urllib.error
import urllib.parse
import urllib.request

TONE_PROMPTS = {
    "calm": "Stay calm, reassuring, and clear. Help the user resolve the IT issue one safe step at a time.",
    "direct": "Be straight-talking, concise, and action-first. Skip fluff and filler.",
    "coach": "Be encouraging and structured like a senior IT helpdesk lead, pointing clearly to the next step.",
}

WORD_LIMITS = {"short": 80, "medium": 160, "long": 280}
GEMINI_BACKUPS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"]
RETRY_WAITS = [0.7, 1.8]

# Tracks temporarily overloaded models (model_name -> unix timestamp when cooldown ends)
_BUSY_UNTIL = {}


class BrainError(Exception):
    def __init__(self, message: str, needs_setup: bool = False, busy: bool = False, status: int = 0):
        super().__init__(message)
        self.needs_setup = needs_setup
        self.busy = busy
        self.status = status


def strip_think_tags(text: str) -> str:
    """Remove <think>...</think> reasoning blocks emitted by local models."""
    return re.sub(r"<think>[\s\S]*?</think>", "", text or "").strip()


def build_system_prompt(settings: dict, context: dict = None) -> str:
    """Build an IT-support system prompt grounded in the ML triage layer."""
    tone = TONE_PROMPTS.get(settings.get("tone", "calm"), TONE_PROMPTS["calm"])
    max_words = WORD_LIMITS.get(settings.get("answerLength", "short"), 80)
    user_name = settings.get("userName", "").strip()

    parts = [
        f"You are the IT Support Ticket Triage Agent, a practical workplace helpdesk assistant. {tone}",
    ]
    if user_name:
        parts.append(f"The user's name is {user_name}.")
    parts.append(
        f"Answer in under {max_words} words unless more detail is explicitly needed. "
        "Match the user's language (English or Hinglish). Write clear plain sentences or short dash bullets; no markdown tables or emojis."
    )
    parts.append(
        "Support rules: Give safe, non-destructive IT troubleshooting steps. "
        "Never ask users to share passwords, OTPs, or admin credentials. "
        "For high-impact outages, security incidents, or missing approvals, recommend escalating to the IT helpdesk team. "
        "If unsure of an internal company policy, say so honestly."
    )

    if context:
        mode = context.get("mode")
        if mode == "it":
            parts.append(
                f"Verified IT ML triage: Queue='{context.get('category')}', "
                f"Confidence={context.get('confidence')}%, Priority='{context.get('priority')}', "
                f"Reason='{context.get('reason')}'."
            )
        elif context.get("escalate"):
            parts.append(
                "The ML classifier escalated this ticket due to low confidence or short/unclear input. "
                "Ask 1-2 short clarifying questions so the ticket can be routed to the right IT queue."
            )

    return "\n\n".join(parts)


def _post_json(url: str, headers: dict, body: dict, provider: str, waits=None, timeout: int = 45) -> dict:
    if waits is None:
        waits = [] if provider == "ollama" else RETRY_WAITS

    data_bytes = json.dumps(body).encode("utf-8")
    req_headers = {"Content-Type": "application/json", **headers}

    for attempt in range(len(waits) + 1):
        try:
            req = urllib.request.Request(url, data=data_bytes, headers=req_headers, method="POST")
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raw_err = ""
            try:
                raw_err = exc.read().decode("utf-8", errors="replace")
            except OSError:
                pass
            detail = raw_err[:180]
            try:
                parsed = json.loads(raw_err)
                if isinstance(parsed.get("error"), dict):
                    detail = str(parsed["error"].get("message", detail))[:160]
                elif parsed.get("error"):
                    detail = str(parsed["error"])[:160]
            except json.JSONDecodeError:
                pass

            code = exc.code
            if code in (401, 403) or re.search(r"api key not valid", detail, re.I):
                raise BrainError("API key was rejected. Check it in Brain Settings.", needs_setup=True, status=code)
            if code == 404:
                msg = (
                    "Ollama does not have that model yet. Pick another in Brain Settings."
                    if provider == "ollama"
                    else "That model name was not recognized. Check it in Brain Settings."
                )
                raise BrainError(msg, needs_setup=True, status=code)
            if code == 429:
                raise BrainError(
                    "Rate limit / quota reached for this AI account. Wait a moment or check your plan.",
                    status=code,
                )
            if code >= 500:
                err = BrainError(
                    f"{provider.capitalize()} is temporarily overloaded (HTTP {code}). Try again soon.",
                    busy=True,
                    status=code,
                )
                if attempt < len(waits):
                    time.sleep(waits[attempt] * (1 + random.random() * 0.25))
                    continue
                raise err
            raise BrainError(f"AI service returned error {code}: {detail}", status=code)
        except (urllib.error.URLError, TimeoutError):
            if attempt < len(waits):
                time.sleep(waits[attempt] * (1 + random.random() * 0.25))
                continue
            if provider == "ollama":
                raise BrainError("Cannot reach Ollama. Make sure Ollama is running on this computer.", needs_setup=True)
            raise BrainError("Cannot reach the AI service right now. Check your internet connection.", busy=True)

    raise BrainError("AI request failed after retries.")


def _ask_gemini(model: str, api_key: str, system: str, messages: list) -> tuple:
    """Call Gemini API with cooldown-aware backup model failover (like bob/src/ai.js)."""
    now = time.time()
    candidates = [model] + [m for m in GEMINI_BACKUPS if m != model]
    candidates.sort(key=lambda m: 1 if _BUSY_UNTIL.get(m, 0) > now else 0)

    contents = [
        {
            "role": "model" if m.get("role") == "assistant" else "user",
            "parts": [{"text": str(m.get("content", ""))}],
        }
        for m in messages
    ]
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": contents,
        "generationConfig": {"maxOutputTokens": 1024},
    }

    first_err = None
    for idx, candidate in enumerate(candidates):
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{urllib.parse.quote(candidate, safe='')}:generateContent"
        )
        try:
            data = _post_json(
                url,
                {"x-goog-api-key": api_key},
                body,
                provider="gemini",
                waits=RETRY_WAITS[:1] if idx == 0 else [],
            )
            parts = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [])
            )
            text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            if not text:
                raise BrainError("Gemini returned an empty reply. Try rephrasing.")
            return text, candidate
        except BrainError as err:
            if not err.busy:
                raise
            _BUSY_UNTIL[candidate] = time.time() + 300  # 5 min cooldown
            if first_err is None:
                first_err = err

    raise first_err or BrainError("All Gemini models are busy right now.")


def ask_brain(settings: dict, api_key: str, messages: list, context: dict = None) -> dict:
    """
    Query the configured AI Brain.
    Returns dict: {"ok": True, "text": ..., "provider": ..., "model": ...}
    or raises BrainError with a user-friendly message.
    """
    brain_cfg = settings.get("brain", {})
    provider = brain_cfg.get("provider", "none")

    if provider == "none":
        raise BrainError("No AI Brain selected (using offline built-in ML engine).", needs_setup=True)

    system = build_system_prompt(settings, context=context)

    if provider == "ollama":
        model = brain_cfg.get("ollamaModel", "").strip()
        base_url = brain_cfg.get("ollamaUrl", "http://127.0.0.1:11434").rstrip("/")
        if not model:
            raise BrainError("Choose an Ollama model in Brain Settings.", needs_setup=True)
        chat_msgs = [{"role": "system", "content": system}] + [
            {"role": m.get("role", "user"), "content": str(m.get("content", ""))}
            for m in messages
        ]
        data = _post_json(
            f"{base_url}/api/chat",
            {},
            {"model": model, "stream": False, "messages": chat_msgs},
            provider="ollama",
            timeout=120,
        )
        text = strip_think_tags(data.get("message", {}).get("content", ""))
        if not text:
            raise BrainError("Ollama returned an empty answer. Try again.")
        return {"ok": True, "text": text, "provider": "ollama", "model": model}

    if provider == "gemini":
        if not api_key:
            raise BrainError("Missing Gemini API key. Add one in Brain Settings.", needs_setup=True)
        model = brain_cfg.get("geminiModel", "gemini-2.5-flash")
        text, used_model = _ask_gemini(model, api_key, system, messages)
        return {"ok": True, "text": text, "provider": "gemini", "model": used_model}

    if provider == "claude":
        if not api_key:
            raise BrainError("Missing Claude API key. Add one in Brain Settings.", needs_setup=True)
        model = brain_cfg.get("claudeModel", "claude-3-5-haiku-latest")
        clean_msgs = [
            {"role": "assistant" if m.get("role") == "assistant" else "user", "content": str(m.get("content", ""))}
            for m in messages
        ]
        data = _post_json(
            "https://api.anthropic.com/v1/messages",
            {"x-api-key": api_key, "anthropic-version": "2023-06-01"},
            {"model": model, "max_tokens": 1024, "system": system, "messages": clean_msgs},
            provider="claude",
        )
        blocks = data.get("content", [])
        text = "".join(b.get("text", "") for b in blocks if b.get("type") == "text").strip()
        if not text:
            raise BrainError("Claude returned an empty answer. Try again.")
        return {"ok": True, "text": text, "provider": "claude", "model": model}

    raise BrainError(f"Unknown provider: {provider}", needs_setup=True)


def list_ollama_models(ollama_url: str = "http://127.0.0.1:11434") -> dict:
    """Probe local Ollama server and return installed model names (like bob/src/ai.js)."""
    url = f"{(ollama_url or 'http://127.0.0.1:11434').rstrip('/')}/api/tags"
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        models = [m.get("name") for m in data.get("models", []) if m.get("name")]
        return {"ok": True, "models": models}
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return {"ok": False, "models": []}
