"""
settings_store.py - Safe, atomic settings & key store for Incident Response Agent.

Inspired by bob/src/store.js:
- Schema-validated merge() and clean() so corrupted JSON can never break the app.
- Atomic file writes (.tmp -> os.replace) to avoid partial/damaged config files.
- Restricts file permissions to owner-only (0600) when storing API keys.
- Never exposes raw API keys in public/sanitized API responses (returns hasKey booleans).
"""

import copy
import json
import os
import time

SETTINGS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "settings.json")

DEFAULTS = {
    "userName": "",
    "tone": "calm",          # calm | direct | coach
    "answerLength": "short", # short | medium | long
    "brain": {
        "provider": "none",  # none | ollama | gemini | claude
        "geminiModel": "gemini-2.5-flash",
        "claudeModel": "claude-3-5-haiku-latest",
        "ollamaModel": "",
        "ollamaUrl": "http://127.0.0.1:11434",
    },
}

VALID_PROVIDERS = {"none", "ollama", "gemini", "claude"}
VALID_TONES = {"calm", "direct", "coach"}
VALID_LENGTHS = {"short", "medium", "long"}


def _merge(base: dict, over) -> dict:
    """Copy only known keys whose type matches base."""
    out = {}
    for key, b_val in base.items():
        o_val = over.get(key) if isinstance(over, dict) else None
        if isinstance(b_val, dict):
            out[key] = _merge(b_val, o_val)
        elif type(o_val) is type(b_val):
            out[key] = o_val
        else:
            out[key] = copy.deepcopy(b_val)
    return out


def clean_settings(raw) -> dict:
    """Validate and clamp settings values safely."""
    v = _merge(DEFAULTS, raw)
    v["userName"] = v["userName"].strip()[:40]
    if v["tone"] not in VALID_TONES:
        v["tone"] = "calm"
    if v["answerLength"] not in VALID_LENGTHS:
        v["answerLength"] = "short"
    if v["brain"]["provider"] not in VALID_PROVIDERS:
        v["brain"]["provider"] = "none"
    v["brain"]["geminiModel"] = v["brain"]["geminiModel"].strip()[:80] or DEFAULTS["brain"]["geminiModel"]
    v["brain"]["claudeModel"] = v["brain"]["claudeModel"].strip()[:80] or DEFAULTS["brain"]["claudeModel"]
    v["brain"]["ollamaModel"] = v["brain"]["ollamaModel"].strip()[:100]
    url = v["brain"]["ollamaUrl"].strip().rstrip("/")
    v["brain"]["ollamaUrl"] = url if url.startswith(("http://", "https://")) else DEFAULTS["brain"]["ollamaUrl"]
    return v


class SettingsStore:
    def __init__(self, path: str = SETTINGS_PATH):
        self.path = path
        raw = {}
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                raw = json.load(f)
        except FileNotFoundError:
            pass
        except (OSError, json.JSONDecodeError):
            # Preserve a damaged file instead of silently overwriting it (like Bob's Store).
            try:
                os.replace(self.path, f"{self.path}.damaged-{int(time.time())}")
            except OSError:
                pass

        self.settings = clean_settings(raw.get("settings"))
        raw_keys = raw.get("keys") if isinstance(raw.get("keys"), dict) else {}
        self.keys = {
            k: str(v).strip()
            for k, v in raw_keys.items()
            if k in ("gemini", "claude") and isinstance(v, str) and v.strip()
        }

    def save(self) -> None:
        os.makedirs(os.path.dirname(self.path) or ".", exist_ok=True)
        tmp = f"{self.path}.tmp"
        payload = {"settings": self.settings, "keys": self.keys}
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, self.path)

    def patch_settings(self, patch: dict) -> dict:
        def deep_merge(a, b):
            out = copy.deepcopy(a)
            for k, v in (b or {}).items():
                if isinstance(v, dict) and isinstance(out.get(k), dict):
                    out[k] = deep_merge(out[k], v)
                else:
                    out[k] = v
            return out

        self.settings = clean_settings(deep_merge(self.settings, patch))
        self.save()
        return self.settings

    def set_key(self, provider: str, value: str) -> None:
        if provider not in ("gemini", "claude"):
            return
        cleaned = (value or "").strip()
        if not cleaned:
            self.keys.pop(provider, None)
        else:
            self.keys[provider] = cleaned
        self.save()

    def get_key(self, provider: str) -> str:
        # Environment variable takes priority when set.
        env_map = {"gemini": "GEMINI_API_KEY", "claude": "ANTHROPIC_API_KEY"}
        env_val = os.environ.get(env_map.get(provider, ""), "").strip()
        if env_val:
            return env_val
        return self.keys.get(provider, "")

    def public_view(self) -> dict:
        """Safe view for HTTP responses: never exposes raw API keys."""
        return {
            "settings": copy.deepcopy(self.settings),
            "hasKeys": {
                "gemini": bool(self.get_key("gemini")),
                "claude": bool(self.get_key("claude")),
            },
        }
