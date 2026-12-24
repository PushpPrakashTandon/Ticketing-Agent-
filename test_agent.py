"""
test_agent.py - Automated unit tests for the IT Support Ticket Triage Agent.

Covers:
- IT ML classifier accuracy on representative tickets across categories
- Priority keyword rules (High / Medium / Low, including security & stuck terms)
- Escalation gate (too short / unknown vocabulary)
- SettingsStore validation, atomic save, and key masking
- Brain layer (<think> stripping, IT system prompt, error handling, Gemini failover)
"""

import os
import tempfile
import unittest
from unittest.mock import patch

import joblib

from agent import MODEL_PATH, analyze_incident_structured, determine_priority, get_vocabulary
import brain
from settings_store import SettingsStore, clean_settings


class TestITSupportML(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = joblib.load(MODEL_PATH)
        cls.vocab = get_vocabulary(cls.model)

    def test_access_ticket_classification(self):
        it_res = analyze_incident_structured(
            "my password expired and i am locked out cannot login to my account",
            self.model,
            self.vocab,
        )
        self.assertEqual(it_res["mode"], "it")
        self.assertFalse(it_res["escalate"])
        self.assertEqual(it_res["category"], "Access")
        self.assertGreaterEqual(it_res["confidence"], 60.0)
        self.assertEqual(it_res["priority"], "High")

    def test_security_and_stuck_keywords_stay_in_it_pipeline(self):
        prio_high, _ = determine_priority("suspicious phishing email hacked account fraud")
        self.assertEqual(prio_high, "High")

        prio_med, _ = determine_priority("laptop stuck on loading screen update error")
        self.assertEqual(prio_med, "Medium")

        prio_low, _ = determine_priority("please order new monitor cable for desk")
        self.assertEqual(prio_low, "Low")

    def test_hardware_or_storage_ticket(self):
        res = analyze_incident_structured(
            "mailbox storage quota is full cannot receive emails please archive old files",
            self.model,
            self.vocab,
        )
        self.assertEqual(res["mode"], "it")
        self.assertFalse(res["escalate"])
        self.assertGreaterEqual(res["confidence"], 60.0)
        self.assertEqual(len(res["steps"]), 3)

    def test_short_and_unclear_inputs_escalate(self):
        short_res = analyze_incident_structured("help", self.model, self.vocab)
        self.assertEqual(short_res["mode"], "escalate")
        self.assertTrue(short_res["escalate"])
        self.assertNotIn("helplines", short_res)

        gibberish_res = analyze_incident_structured("zzzzq xxxpw qqqvv", self.model, self.vocab)
        self.assertEqual(gibberish_res["mode"], "escalate")
        self.assertTrue(gibberish_res["escalate"])


class TestSettingsStore(unittest.TestCase):
    def test_clean_rejects_invalid_values(self):
        s = clean_settings(
            {
                "tone": "angry-pirate",
                "answerLength": "novel",
                "brain": {"provider": "unknown", "ollamaUrl": "ftp://bad"},
            }
        )
        self.assertEqual(s["tone"], "calm")
        self.assertEqual(s["answerLength"], "short")
        self.assertEqual(s["brain"]["provider"], "none")
        self.assertEqual(s["brain"]["ollamaUrl"], "http://127.0.0.1:11434")

    def test_atomic_save_and_key_masking(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = os.path.join(tmp, "settings.json")
            store = SettingsStore(cfg_path)
            store.patch_settings({"userName": "Vivek", "brain": {"provider": "gemini"}})
            store.set_key("gemini", "AIzaFakeSecretKey123")

            reloaded = SettingsStore(cfg_path)
            self.assertEqual(reloaded.settings["userName"], "Vivek")
            view = reloaded.public_view()
            self.assertTrue(view["hasKeys"]["gemini"])
            self.assertNotIn("AIzaFakeSecretKey123", str(view))


class TestBrainLayer(unittest.TestCase):
    def test_strip_think_tags(self):
        raw = "<think>internal reasoning</think>Reset your password via the IT portal."
        self.assertEqual(brain.strip_think_tags(raw), "Reset your password via the IT portal.")

    def test_none_provider_raises_needs_setup(self):
        s = clean_settings({"brain": {"provider": "none"}})
        with self.assertRaises(brain.BrainError) as ctx:
            brain.ask_brain(s, "", [{"role": "user", "content": "hi"}])
        self.assertTrue(ctx.exception.needs_setup)

    def test_system_prompt_includes_it_context(self):
        s = clean_settings({"tone": "direct", "userName": "Vivek"})
        ctx = {
            "mode": "it",
            "category": "Access",
            "confidence": 92.4,
            "priority": "High",
            "reason": "Matched urgent/critical keyword(s): locked out",
        }
        prompt = brain.build_system_prompt(s, context=ctx)
        self.assertIn("Vivek", prompt)
        self.assertIn("Access", prompt)
        self.assertIn("92.4", prompt)
        self.assertIn("High", prompt)
        self.assertNotIn("100 Police", prompt)
        self.assertNotIn("108 Ambulance", prompt)

    def test_gemini_backup_failover(self):
        brain._BUSY_UNTIL.clear()
        calls = []

        def fake_post(url, headers, body, provider, waits=None, timeout=45):
            calls.append(url)
            if "gemini-2.5-flash:" in url:
                raise brain.BrainError("Overloaded", busy=True, status=503)
            return {
                "candidates": [
                    {"content": {"parts": [{"text": "Use the self-service password reset portal."}]}}
                ]
            }

        with patch.object(brain, "_post_json", side_effect=fake_post):
            s = clean_settings(
                {"brain": {"provider": "gemini", "geminiModel": "gemini-2.5-flash"}}
            )
            reply = brain.ask_brain(
                s, "fake-key", [{"role": "user", "content": "password expired locked out"}]
            )
            self.assertTrue(reply["ok"])
            self.assertEqual(reply["provider"], "gemini")
            self.assertNotEqual(reply["model"], "gemini-2.5-flash")
            self.assertGreaterEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
