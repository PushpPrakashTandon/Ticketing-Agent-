"""
app.py - Local HTTP API server for the IT Support Ticket Triage Agent.

Endpoints:
- GET  /api/health         -> Server status & active AI Brain provider
- GET  /api/settings       -> Safe settings view (never exposes raw API keys)
- POST /api/settings       -> Save Brain provider, tone, length, and optional API keys
- GET  /api/ollama/models  -> Detect installed local Ollama models
- POST /api/analyze        -> IT Support ML triage + optional AI Brain advice
- POST /api/chat           -> Follow-up IT Q&A through configured AI Brain

Run:
    python app.py
"""

import json
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import joblib

from agent import MODEL_PATH, analyze_incident_structured, get_vocabulary
from brain import BrainError, ask_brain, list_ollama_models
from settings_store import SettingsStore

HOST = "127.0.0.1"
PORT = 8000

if not os.path.exists(MODEL_PATH):
    print(f"ERROR: '{MODEL_PATH}' not found. Run 'python train.py' first.")
    sys.exit(1)

MODEL = joblib.load(MODEL_PATH)
VOCABULARY = get_vocabulary(MODEL)
STORE = SettingsStore()


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, payload: dict, status: int = 200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", 0))
        raw_body = self.rfile.read(length).decode("utf-8") if length else "{}"
        try:
            data = json.loads(raw_body)
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json(
                {
                    "status": "ok",
                    "it_classes": len(MODEL.classes_),
                    "brain_provider": STORE.settings["brain"]["provider"],
                }
            )
        elif path == "/api/settings":
            self._send_json(STORE.public_view())
        elif path == "/api/ollama/models":
            qs = urllib.parse.parse_qs(parsed.query)
            url = (qs.get("url") or [STORE.settings["brain"]["ollamaUrl"]])[0]
            self._send_json(list_ollama_models(url))
        elif path == "/":
            self._send_json(
                {
                    "service": "IT Support Ticket Triage Agent API",
                    "frontend_url": "http://127.0.0.1:3000",
                    "brain_provider": STORE.settings["brain"]["provider"],
                }
            )
        else:
            self._send_json({"error": "Not found"}, status=404)

    def do_POST(self):
        payload = self._read_json()

        if self.path == "/api/settings":
            if isinstance(payload.get("settings"), dict):
                STORE.patch_settings(payload["settings"])
            if "geminiKey" in payload:
                STORE.set_key("gemini", str(payload.get("geminiKey") or ""))
            if "claudeKey" in payload:
                STORE.set_key("claude", str(payload.get("claudeKey") or ""))
            self._send_json(STORE.public_view())
            return

        if self.path == "/api/analyze":
            text = str(payload.get("text", ""))
            result = analyze_incident_structured(text, MODEL, VOCABULARY)

            # Enrich with optional AI Brain advice while keeping ML triage primary.
            provider = STORE.settings["brain"]["provider"]
            use_ai = payload.get("use_ai", True)
            if use_ai and provider != "none" and text.strip():
                try:
                    reply = ask_brain(
                        STORE.settings,
                        STORE.get_key(provider),
                        [{"role": "user", "content": text}],
                        context=result,
                    )
                    result["ai_advice"] = reply["text"]
                    result["ai_provider"] = reply["provider"]
                    result["ai_model"] = reply["model"]
                except BrainError as err:
                    result["brain_error"] = str(err)
                    result["brain_needs_setup"] = err.needs_setup
            self._send_json(result)
            return

        if self.path == "/api/chat":
            messages = payload.get("messages")
            context = payload.get("context") if isinstance(payload.get("context"), dict) else None
            if not isinstance(messages, list) or not messages:
                self._send_json({"ok": False, "error": "Please provide a message."}, status=400)
                return
            provider = STORE.settings["brain"]["provider"]
            try:
                reply = ask_brain(
                    STORE.settings,
                    STORE.get_key(provider),
                    messages[-10:],
                    context=context,
                )
                self._send_json(reply)
            except BrainError as err:
                self._send_json(
                    {
                        "ok": False,
                        "error": str(err),
                        "needs_setup": err.needs_setup,
                    },
                    status=200,
                )
            return

        self._send_json({"error": "Not found"}, status=404)

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"IT Support Ticket Triage Agent API running at http://{HOST}:{PORT}")
    print(f"Active AI Brain: {STORE.settings['brain']['provider']}")
    print("Open the Next.js UI at http://127.0.0.1:3000")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()
