# IT Support Ticket Triage Agent — Complete Documentation

This is the complete guide for **users** and **developers** covering what the **IT Support Ticket Triage Agent** does, how it was built, how every file works, the full frontend & backend technology stack, dataset and ML metrics, API reference, setup instructions, and troubleshooting.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [How It Works (Architecture & Flow)](#2-how-it-works-architecture--flow)
3. [Technology Stack](#3-technology-stack)
4. [Project Structure](#4-project-structure)
5. [Dataset & Machine Learning Pipeline](#5-dataset--machine-learning-pipeline)
6. [Backend Deep Dive](#6-backend-deep-dive)
7. [HTTP API Reference](#7-http-api-reference)
8. [Frontend Deep Dive](#8-frontend-deep-dive)
9. [End-User Guide](#9-end-user-guide)
10. [Developer Guide](#10-developer-guide)
11. [Configuration, Security & Privacy](#11-configuration-security--privacy)
12. [Troubleshooting & FAQ](#12-troubleshooting--faq)
13. [Limitations & Future Roadmap](#13-limitations--future-roadmap)

---

## 1. Project Overview

The **IT Support Ticket Triage Agent** is a full-stack machine learning application that automates first-line IT helpdesk ticket triage. When a user submits a ticket description, the system:

1. **Validates the input** — Rejects inputs that are too short, unclear, or contain too few recognizable IT terms instead of guessing blindly.
2. **Classifies the ticket into 1 of 8 IT queues** — Using a trained, probability-calibrated `LinearSVC` text classifier built on **47,837 real Kaggle IT support tickets** (**86.81% test accuracy**, **0.8670 Macro F1**).
3. **Applies a 60% confidence escalation gate** — If the model's highest predicted probability is below `60%`, it escalates the ticket to human IT support.
4. **Assigns priority (`High`, `Medium`, `Low`)** — Using transparent, whole-word keyword matching rules and explains *why* that priority was chosen.
5. **Provides 3 safe troubleshooting steps** — Tailored to the predicted IT category, rendered as an interactive checklist in the web UI.
6. **Optionally enriches with an AI Brain** — Supports pluggable LLM guidance and follow-up Q&A via **Ollama (local)**, **Google Gemini** (with retry + backup model failover), or **Anthropic Claude** — while remaining **100% functional offline** with zero API keys required.

It can be used through:
- **Web Interface** (Next.js + React + Tailwind CSS on `http://127.0.0.1:3000`) with an interactive **Bob IT Helper** floating mascot.
- **Terminal CLI** (`python agent.py`) for quick command-line ticket triage.
- **Local REST API** (`python app.py` on `http://127.0.0.1:8000`) for integrations.

---

## 2. How It Works (Architecture & Flow)

The project uses a clean decoupled architecture: a **Next.js frontend** talks to a **Python standard-library HTTP backend** through Next.js API rewrites (`/api/* -> http://127.0.0.1:8000/api/*`).

```mermaid
flowchart LR
    User["User (Browser or CLI)"] --> UI["Next.js Frontend\n(127.0.0.1:3000)"]
    UI -->|"/api/* rewrite"| API["Python API Server\napp.py (127.0.0.1:8000)"]
    User -->|"Terminal"| CLI["CLI Runner\nagent.py"]

    API --> Triage["Triage Logic\nanalyze_incident_structured()"]
    CLI --> Triage

    Triage --> Guards["Input Validation Guards\n(min words/chars/known vocab)"]
    Guards --> ML["Calibrated Linear SVM\nmodel.joblib (8 classes)"]
    ML --> Gate{"Confidence >= 60%?"}
    Gate -->|"No"| Esc["Escalate to Human IT"]
    Gate -->|"Yes"| Prio["Priority Rules + 3 Steps\n(High / Medium / Low)"]

    API --> Store["SettingsStore\nsettings_store.py / settings.json"]
    API --> Brain["Optional AI Brain\nbrain.py"]
    Brain --> None["Offline (none)"]
    Brain --> Ollama["Ollama (Local LLM)"]
    Brain --> Gemini["Gemini API (failover)"]
    Brain --> Claude["Claude API"]
```

### Design Principles
- **ML-first, LLM-optional:** The core classifier, priority logic, and troubleshooting steps are deterministic and run locally without any external API or paid key.
- **Zero extra backend HTTP dependencies:** Both `brain.py` and `app.py` use only Python's standard library (`urllib`, `http.server`, `json`).
- **Safe failure:** Unclear tickets escalate instead of hallucinating a category; damaged settings files are backed up rather than silently wiped.
- **No secret leakage:** Raw API keys are never returned by `/api/settings`. Only boolean `hasKeys` flags are exposed to the frontend.

---

## 3. Technology Stack

### Frontend
| Technology | Version | Role |
| :--- | :--- | :--- |
| **Next.js** | `14.2.21` | React framework (App Router), static optimization, `/api/*` proxy rewrites |
| **React / React DOM** | `18.3.1` | Component UI and client-side state |
| **TypeScript** | `5.7.2` | Strict type safety across components |
| **Tailwind CSS** | `3.4.17` | Utility-first styling, responsive grid layout |
| **PostCSS / Autoprefixer** | `8.4.49` / `10.4.20` | CSS processing pipeline |
| **lucide-react** | `0.469.0` | Crisp UI icons |
| **Google Fonts (`next/font/google`)** | — | `IBM Plex Sans` (UI text) & `IBM Plex Mono` (code/metrics/IDs) |
| **Custom SVG Engine** | Vanilla JS/CSS | `public/bob/character.js` & `character.css` (animated Bob mascot) |

### Backend & Machine Learning
| Technology | Version | Role |
| :--- | :--- | :--- |
| **Python** | `3.12+` (tested on `3.12.5`) | Backend runtime, ML pipeline, CLI |
| **scikit-learn** | `1.9.1` | `TfidfVectorizer`, `LinearSVC`, `LogisticRegression`, `MultinomialNB`, `GridSearchCV`, `CalibratedClassifierCV` |
| **pandas** | `3.1.1` | Loading, cleaning, deduplicating CSV dataset |
| **joblib** | `1.6.0` | Serializing/loading `model.joblib` (~31.7 MB) |
| **matplotlib** | `3.11.2` | Generating `confusion_matrix.png` during training |
| **Python stdlib** | Built-in | `http.server.ThreadingHTTPServer`, `urllib.request`, `json`, `re`, `os`, `unittest` |

### Optional AI Providers (Configured in Brain Settings)
| Provider | Endpoint | Notes |
| :--- | :--- | :--- |
| **Offline (`none`)** | — | Default. Built-in ML classifier only |
| **Ollama** | `http://127.0.0.1:11434` (configurable) | Local LLM via `/api/tags` & `/api/chat`; strips `<think>...</think>` blocks |
| **Google Gemini** | `generativelanguage.googleapis.com` | Default `gemini-2.5-flash` with retry + cooldown backup failover |
| **Anthropic Claude** | `api.anthropic.com/v1/messages` | Default `claude-3-5-haiku-latest` with retry + clean error mapping |

---

## 4. Project Structure

```text
TicketingAgewnt/
├── data/
│   └── all_tickets_processed_improved_v3.csv  # Kaggle dataset (47,837 tickets, ~14.6 MB)
├── train.py                                   # End-to-end training, CV, tuning & calibration
├── model.joblib                               # Trained calibrated LinearSVC pipeline (~31.7 MB)
├── confusion_matrix.png                       # Held-out test set confusion matrix visual
├── agent.py                                   # Shared triage logic + Terminal CLI
├── app.py                                     # Multi-threaded local HTTP API server (port 8000)
├── brain.py                                   # Pluggable AI Brain (none/ollama/gemini/claude)
├── settings_store.py                          # Atomic, schema-validated settings & key store
├── test_agent.py                              # Automated unittest suite (10 tests)
├── requirements.txt                           # Python dependencies
├── README.md                                  # Quick-start overview
├── DOCUMENTATION.md                           # This complete developer & user guide
└── frontend/
    ├── package.json                           # Node scripts & dependencies
    ├── package-lock.json                      # Locked npm dependency tree
    ├── next.config.mjs                        # Rewrites /api/* -> http://127.0.0.1:8000/api/*
    ├── tsconfig.json                          # TypeScript config (strict: true, @/* alias)
    ├── tailwind.config.ts                     # Custom font family variables
    ├── postcss.config.mjs                     # PostCSS plugins
    ├── app/
    │   ├── globals.css                        # Tailwind layers & base styles
    │   ├── layout.tsx                         # Fonts, HTML shell & page metadata
    │   └── page.tsx                           # Renders <IncidentWorkbench />
    ├── components/
    │   ├── IncidentWorkbench.tsx              # Main 2-tab workspace (Ticket Triage + Brain Settings)
    │   └── BobAssistant.tsx                   # Floating animated SVG assistant widget
    └── public/
        └── bob/
            ├── character.js                   # Procedural SVG renderer for Bob
            └── character.css                  # Animations (blink, wave, talking, mood)
```

---

## 5. Dataset & Machine Learning Pipeline

### 5.1 Dataset Overview
- **File:** `data/all_tickets_processed_improved_v3.csv`
- **Rows:** `47,837` (0 missing values, 0 duplicate rows after cleaning)
- **Columns:**
  - `Document` — Preprocessed IT support ticket text
  - `Topic_group` — Target IT support queue label (8 classes)

#### Class Distribution (Full Dataset)
| Category (`Topic_group`) | Count | Share |
| :--- | ---: | ---: |
| `Hardware` | 13,617 | 28.47% |
| `HR Support` | 10,915 | 22.82% |
| `Access` | 7,125 | 14.90% |
| `Miscellaneous` | 7,060 | 14.76% |
| `Storage` | 2,777 | 5.81% |
| `Purchase` | 2,464 | 5.15% |
| `Internal Project` | 2,119 | 4.43% |
| `Administrative rights` | 1,760 | 3.68% |
| **Total** | **47,837** | **100.00%** |

Because the dataset is **imbalanced** (e.g., `Hardware` has ~7.7× more tickets than `Administrative rights`), the pipeline uses `class_weight="balanced"` and optimizes **Macro F1** instead of raw accuracy.

### 5.2 Training Steps (`train.py`)
1. **Cleaning (`clean_text`)** — Lowercases text, removes non-letter characters (`[^a-z\s]`), and collapses whitespace. Exact same function is reused in `agent.py` to prevent train/serve skew.
2. **Stratified Split** — `80%` train (**38,269 tickets**) / `20%` test (**9,568 tickets**) with `random_state=42` and `stratify=y`.
3. **Feature Extraction (`TfidfVectorizer`)** — Word unigrams + bigrams (`ngram_range=(1, 2)`), `max_features=50000`, `sublinear_tf=True`, tuned `min_df`.
4. **Model Comparison (5-Fold Stratified CV, Training Set Only, Macro F1):**
   - `LinearSVC(class_weight="balanced")`: **0.8580** *(winner)*
   - `LogisticRegression(max_iter=1000, class_weight="balanced")`: `0.8570`
   - `MultinomialNB()`: `0.6521`
5. **Hyperparameter Tuning (`GridSearchCV`, 3-Fold Macro F1):**
   - Best parameters: `{'clf__C': 0.5, 'tfidf__min_df': 3}` (`0.8601` 3-fold CV Macro F1)
   - Final vocabulary size: **50,000** n-gram features.
6. **Probability Calibration (`CalibratedClassifierCV`):**
   - `LinearSVC` does not natively output probabilities (`predict_proba`). Wrapping it with **5-fold sigmoid (Platt scaling)** enables reliable confidence scores for the 60% escalation gate.
7. **Final Held-Out Evaluation & Saving:**
   - Evaluated **once** on the 9,568 test tickets.
   - Confusion matrix saved to `confusion_matrix.png`.
   - Final calibrated model serialized to `model.joblib`.

### 5.3 Verified Test Set Results (9,568 Tickets)
- **Overall Accuracy:** `86.81%`
- **Macro Average F1:** `0.8670` (Precision `0.8836`, Recall `0.8526`)
- **Weighted Average F1:** `0.8681` (Precision `0.8692`, Recall `0.8681`)

| Category | Precision | Recall | F1-Score | Support |
| :--- | ---: | ---: | ---: | ---: |
| `Access` | 0.9111 | 0.9060 | 0.9085 | 1,425 |
| `Administrative rights` | 0.8495 | 0.7216 | 0.7803 | 352 |
| `HR Support` | 0.8754 | 0.8754 | 0.8754 | 2,183 |
| `Hardware` | 0.8326 | 0.8767 | 0.8541 | 2,724 |
| `Internal Project` | 0.8829 | 0.8538 | 0.8681 | 424 |
| `Miscellaneous` | 0.8362 | 0.8385 | 0.8373 | 1,412 |
| `Purchase` | 0.9580 | 0.8783 | 0.9164 | 493 |
| `Storage` | 0.9235 | 0.8703 | 0.8961 | 555 |

---

## 6. Backend Deep Dive

### 6.1 `agent.py` — Core Triage Logic & CLI
- Resolves `MODEL_PATH` relative to `__file__`, so scripts work regardless of your current working directory.
- **Validation Guards:**
  - `MIN_WORDS = 3`
  - `MIN_CHARS = 10`
  - `MIN_KNOWN_WORDS = 2` (checked against the TF-IDF vocabulary extracted via `get_vocabulary(model)`)
  - `CONFIDENCE_THRESHOLD = 0.60` (60%)
- **Priority Keyword Engine (`determine_priority`)** — Whole-word regex (`\b...\b`) matching:
  - **High Priority:** `server down`, `data loss`, `locked out`, `cannot login`, `cant login`, `unable to work`, `stopped working`, `outage`, `urgent`, `critical`, `emergency`, `production`, `down`, `crash`, `crashed`, `security`, `breach`, `hacked`, `ransomware`, `malware`, `virus`, `phishing`, `blacklisted`, `fraud`, `asap`, `immediately`.
  - **Medium Priority:** `not working`, `error`, `failed`, `failing`, `fail`, `broken`, `slow`, `missing`, `denied`, `expired`, `expire`, `full`, `password`, `reset`, `issue`, `problem`, `disconnect`, `timeout`, `stuck`, `warning`, `freeze`, `freezing`, `unable`, `cannot`, `cant`.
  - **Low Priority:** Default when no urgent or error keywords match.
- **Troubleshooting Checklists (`TROUBLESHOOTING_STEPS`):** 3 concise, safe, non-destructive action steps per IT category.
- **CLI Commands:** Enter any ticket description, `brain` (show active provider/tone/length), or `exit`.

### 6.2 `app.py` — Local HTTP API Server
- Runs Python's **`ThreadingHTTPServer`** on `127.0.0.1:8000` so concurrent requests (e.g., slow LLM call + health check) do not block each other.
- Loads `model.joblib`, extracts `VOCABULARY`, and initializes `SettingsStore()` once at startup.
- Silently passes `log_message()` to keep terminal output clean.
- Enriches `/api/analyze` with `ai_advice` only when `use_ai` is true and the configured provider is not `"none"`.

### 6.3 `brain.py` — Pluggable AI Brain Layer
- `build_system_prompt(settings, context)`: Grounded in ML triage output (`Queue`, `Confidence`, `Priority`, `Reason`) or escalation guidance. Supports English and Hinglish responses without asking for passwords/OTPs/admin credentials.
- **Tone Presets:** `calm`, `direct`, `coach`.
- **Length Limits:** `short` (`< 80` words), `medium` (`< 160` words), `long` (`< 280` words).
- **Ollama Handling:** Uses `/api/chat` (`stream: false`, timeout `120s`) and strips `<think>...</think>` reasoning tags emitted by reasoning models.
- **Gemini Failover:** Tries configured model first, then cycles through `["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"]`. Marks overloaded (`5xx` / timeout) models in `_BUSY_UNTIL` for a **5-minute cooldown** so subsequent requests skip busy models immediately.
- **HTTP Error Mapping:** Converts `401/403`, `404`, `429`, `5xx`, and network errors into readable `BrainError(message, needs_setup, busy, status)`.

### 6.4 `settings_store.py` — Safe Atomic Configuration Store
- Persists config and optional API keys to `settings.json` beside `settings_store.py`.
- **Schema validation (`clean_settings` / `_merge`):** Drops unknown keys, checks exact Python types, clamps string lengths, and rejects invalid enums or non-HTTP(S) Ollama URLs.
- **Damaged file protection:** If `settings.json` fails JSON parsing, renames it to `settings.json.damaged-<timestamp>` instead of silently overwriting it.
- **Atomic writes:** Writes to `settings.json.tmp`, calls `os.chmod(tmp, 0o600)`, then atomically swaps with `os.replace(tmp, self.path)`.
- **Environment variable priority:** `GEMINI_API_KEY` and `ANTHROPIC_API_KEY` override stored keys when set.
- **Public view:** `public_view()` returns `{ "settings": ..., "hasKeys": { "gemini": bool, "claude": bool } }` — raw keys are never sent back to the browser.

---

## 7. HTTP API Reference

Base URL (direct): `http://127.0.0.1:8000`  
Base URL (via Next.js proxy): `http://127.0.0.1:3000`

### `GET /`
Returns basic API metadata.
```json
{
  "service": "IT Support Ticket Triage Agent API",
  "frontend_url": "http://127.0.0.1:3000",
  "brain_provider": "none"
}
```

### `GET /api/health`
Health check endpoint used to verify server readiness.
```json
{
  "status": "ok",
  "it_classes": 8,
  "brain_provider": "none"
}
```

### `GET /api/settings`
Returns sanitized settings without raw API keys.
```json
{
  "settings": {
    "userName": "",
    "tone": "calm",
    "answerLength": "short",
    "brain": {
      "provider": "none",
      "geminiModel": "gemini-2.5-flash",
      "claudeModel": "claude-3-5-haiku-latest",
      "ollamaModel": "",
      "ollamaUrl": "http://127.0.0.1:11434"
    }
  },
  "hasKeys": {
    "gemini": false,
    "claude": false
  }
}
```

### `POST /api/settings`
Updates settings and/or stores or clears API keys (send `""` to clear a key).
```json
{
  "settings": {
    "userName": "Vivek",
    "tone": "direct",
    "answerLength": "short",
    "brain": { "provider": "gemini" }
  },
  "geminiKey": "AIza..."
}
```
Returns the updated `public_view()`.

### `GET /api/ollama/models?url=http://127.0.0.1:11434`
Probes a local Ollama server's `/api/tags` endpoint.
```json
{ "ok": true, "models": ["llama3.2:latest"] }
```

### `POST /api/analyze`
Classifies an IT support ticket and optionally attaches AI Brain guidance.

**Request:**
```json
{
  "text": "my password expired and i am locked out cannot login to my account",
  "use_ai": true
}
```

**Response (classified IT ticket):**
```json
{
  "mode": "it",
  "escalate": false,
  "category": "Access",
  "confidence": 99.1,
  "priority": "High",
  "severity": "High",
  "reason": "Matched urgent/critical keyword(s): locked out, cannot login",
  "steps": [
    "Verify your username and check that Caps Lock is turned off before retrying login.",
    "Use the official self-service password reset portal or clear browser cache and cookies.",
    "Confirm which specific app or folder you need access to and submit manager approval if required."
  ]
}
```

**Response (escalated ticket):**
```json
{
  "mode": "escalate",
  "escalate": true,
  "reason": "Input is too short or unclear. Please describe your IT issue in more detail."
}
```
When an AI Brain is enabled, responses may also include `ai_advice`, `ai_provider`, and `ai_model` (or `brain_error` and `brain_needs_setup` on error).

### `POST /api/chat`
Follow-up Q&A grounded in the active triage result. Uses the last 10 messages.

**Request:**
```json
{
  "messages": [
    { "role": "user", "content": "my password expired and i am locked out" },
    { "role": "assistant", "content": "Classified into Access (99.1% confidence, High priority)." },
    { "role": "user", "content": "which details should i share with IT?" }
  ],
  "context": {
    "mode": "it",
    "category": "Access",
    "confidence": 99.1,
    "priority": "High",
    "reason": "Matched urgent/critical keyword(s): locked out"
  }
}
```

**Response:**
```json
{ "ok": true, "text": "...", "provider": "gemini", "model": "gemini-2.5-flash" }
```
On failure returns `{ "ok": false, "error": "...", "needs_setup": true/false }`.

---

## 8. Frontend Deep Dive

- **`next.config.mjs`**: Proxies `/api/:path*` to `http://127.0.0.1:8000/api/:path*`, so the browser never hits CORS issues against port `8000`.
- **`app/layout.tsx`**: Loads `IBM Plex Sans` and `IBM Plex Mono` via `next/font/google`, attaches CSS variables (`--font-ibm-plex-sans`, `--font-ibm-plex-mono`), and configures page metadata.
- **`components/IncidentWorkbench.tsx`**: Main client workbench with 2 tabs:
  - **Ticket Triage:** Input textarea (`Ctrl+Enter` / `Cmd+Enter` submit), live word count, classified result card (queue icon, ML confidence progress bar, priority badge, rule explanation, interactive checklist), AI Brain advice strip, follow-up Q&A chat (with alternating user/assistant history), session history (up to 8 recent tickets with monotonic `INC-2041+` IDs), quick example tickets sidebar, and 5-fold CV bar chart.
  - **Brain Settings:** Provider cards (`Offline ML`, `Ollama`, `Gemini`, `Claude`), Ollama model auto-detect button, masked API key inputs with `Saved` indicator & `Clear` button, plus `userName`, `tone`, and `answerLength` controls.
- **`components/BobAssistant.tsx` + `public/bob/character.{js,css}`**: Animated SVG character living in the bottom-right corner. Reacts to triage states (`loading`, `escalate`, `it`), blinks naturally, toggles Sunglasses & Robot Pet, minimizes/restores cleanly, and sends quick IT queries to `/api/analyze`.

---

## 9. End-User Guide

### Using the Web App (`http://127.0.0.1:3000`)
1. **Classify a Ticket:**
   - Open the **Ticket Triage** tab.
   - Type your IT issue (at least 3 words / 10 characters) or click any **Try Example Tickets** item on the right sidebar.
   - Click **Classify Ticket** (or press `Ctrl+Enter` / `Cmd+Enter`).
2. **Read the Result:**
   - Check the assigned **IT Support Queue** (e.g., `Access`, `Hardware`, `Storage`).
   - Check **ML Confidence** (must be `>= 60%` to avoid escalation).
   - Check **Priority** and the **Priority rule** explanation.
   - Click each item in **Safe Troubleshooting Steps** to check it off as you complete it.
3. **Review Past Tickets:**
   - Click any row in **Session History** to inspect previous triage results from the current browser session.
4. **Use Optional AI Advice & Follow-Up Chat:**
   - Open **Brain Settings**.
   - Choose **Ollama (Local)**, **Gemini**, or **Claude**, configure the model/key, and click **Save Settings**.
   - Return to **Ticket Triage** and classify a ticket — an **AI Brain Advice** panel and **Ask Follow-Up** chat box will appear automatically.
5. **Use Bob IT Helper:**
   - Click the Bob character in the bottom-right corner for quick triage or preset ticket buttons (`Locked out`, `Storage full`, `Admin access`, `Laptop issue`).
   - Click **Open full triage in main panel →** to load the full checklist and metadata.

### Using the Terminal CLI
```bash
python agent.py
```
- Type any IT ticket description and press Enter.
- Type `brain` to see the active AI provider, tone, and answer length.
- Type `exit` to quit.

---

## 10. Developer Guide

### 10.1 Prerequisites
- **Python 3.12+** with `pip`
- **Node.js 18+** (includes `npm`)
- Optional: **Ollama** installed locally if testing local LLM advice

### 10.2 Installation & Running Locally

#### Step 1: Install Python dependencies
```bash
pip install -r requirements.txt
```

#### Step 2: Run automated unit tests
```bash
python test_agent.py
```
Runs 10 unit tests covering:
- `TestITSupportML`: `Access` classification & priority, security/stuck keywords staying in IT pipeline, `Storage` ticket classification, short & gibberish input escalation.
- `TestSettingsStore`: invalid value sanitization, atomic save, and API key masking.
- `TestBrainLayer`: `<think>` tag stripping, `none` provider setup error, IT system prompt grounding, and mocked Gemini backup failover.

#### Step 3: Start the Python API server (Terminal 1)
```bash
python app.py
```
Expected output:
```text
IT Support Ticket Triage Agent API running at http://127.0.0.1:8000
Active AI Brain: none
Open the Next.js UI at http://127.0.0.1:3000
```

#### Step 4: Build & start the Next.js frontend (Terminal 2)
On **Windows PowerShell** (use `npm.cmd` if `npm.ps1` is blocked by execution policy):
```powershell
cd frontend
npm.cmd install
npm.cmd run build
npm.cmd run start
```
On **macOS / Linux:**
```bash
cd frontend
npm install
npm run build
npm run start
```
For hot-reloading during frontend development, run `npm run dev` (or `npm.cmd run dev`) instead of `build` + `start`.

Open **http://127.0.0.1:3000** in your browser.

### 10.3 Retraining the ML Model
If you update `data/all_tickets_processed_improved_v3.csv` or change features/hyperparameters in `train.py`:
```bash
python train.py
```
This regenerates both `model.joblib` and `confusion_matrix.png`. Restart `app.py` afterward so it loads the new model.

### 10.4 Extending the Project
- **Add or adjust priority keywords:** Edit `HIGH_PRIORITY_KEYWORDS` or `MEDIUM_PRIORITY_KEYWORDS` in `agent.py`.
- **Customize troubleshooting checklists:** Edit `TROUBLESHOOTING_STEPS` in `agent.py` (keys must match `model.classes_`).
- **Adjust escalation strictness:** Update `CONFIDENCE_THRESHOLD`, `MIN_WORDS`, `MIN_CHARS`, or `MIN_KNOWN_WORDS` in `agent.py`.
- **Add a new AI provider:**
  1. Add the provider name to `VALID_PROVIDERS` and `DEFAULTS` in `settings_store.py`.
  2. Add a branch in `ask_brain()` in `brain.py` using `_post_json()`.
  3. Add the provider card and fields to `PROVIDER_META` and the **Brain Settings** tab in `frontend/components/IncidentWorkbench.tsx`.
- **Use environment variables for API keys:**
  ```powershell
  $env:GEMINI_API_KEY="your-key"
  $env:ANTHROPIC_API_KEY="your-key"
  python app.py
  ```
  Environment variables automatically take priority over `settings.json`.

---

## 11. Configuration, Security & Privacy

- **Local-only binding:** Both servers bind to `127.0.0.1` (`8000` and `3000`), not `0.0.0.0`.
- **No key exposure:** `GET /api/settings` and `POST /api/settings` never return raw keys — only `hasKeys.gemini` / `hasKeys.claude` booleans.
- **Storage permissions:** `settings.json` is written atomically and marked `0600` (owner-read/write on Linux/macOS). **On Windows**, POSIX `chmod` does not enforce full NTFS ACL isolation, so avoid storing sensitive keys in shared folders or committing `settings.json` to Git.
- **External data:** When provider is `none` (default), **zero** ticket text leaves your machine. When using Gemini or Claude, ticket text and triage context are sent to that provider's API using your own key.
- **Next.js dependency note:** `npm install` currently reports a security advisory for `next@14.2.21`. Upgrade Next.js to a patched release before any non-local or production deployment.

---

## 12. Troubleshooting & FAQ

| Issue | Cause & Fix |
| :--- | :--- |
| `npm.ps1 cannot be loaded because running scripts is disabled` (Windows) | Use `npm.cmd` instead of `npm` (e.g., `npm.cmd install`, `npm.cmd run build`, `npm.cmd run start`). |
| `Unable to reach local Python backend (port 8000)` | Start `python app.py` in a separate terminal and verify `http://127.0.0.1:8000/api/health`. |
| `ERROR: 'model.joblib' not found` | Make sure `model.joblib` exists in the project root, or run `python train.py` to generate it. |
| `next/font error: Failed to fetch IBM Plex Sans/Mono` | `next build` requires internet access the first time to download Google Fonts. |
| `Ollama is not reachable on that URL` | Ensure Ollama is installed and running locally (`ollama serve`) on `http://127.0.0.1:11434`. |
| Ticket keeps getting escalated | The text is shorter than 3 words / 10 chars, has fewer than 2 known IT terms, or ML confidence is below `60%`. Add a clear description (e.g., affected app, error, or action needed). |
| `python3` not found on Windows | Use `python` instead of `python3`. |
| Port `8000` or `3000` already in use | Stop the previous process or change `PORT` in `app.py` (and matching destination in `frontend/next.config.mjs`) / `-p` in `frontend/package.json`. |

---

## 13. Limitations & Future Roadmap

### Current Limitations
- Single-label classification only — a ticket spanning both `Access` and `Hardware` gets only its top queue.
- Priority detection is rule-based (keyword matching), not a separate ML model.
- Session history in the web UI is stored in React state only (resets on page refresh).
- `settings.json` stores keys in plaintext locally (no OS keychain/DPAPI encryption yet).
- `app.py` uses Python's stdlib `ThreadingHTTPServer`, ideal for local/demo use rather than high-concurrency production traffic.

### Good Next Steps
- Upgrade Next.js to a patched version.
- Persist ticket history in SQLite or JSON with export (CSV/JSON).
- Add a REST endpoint to expose per-class confidence probabilities (top-3 queues) in the UI.
- Add `.gitignore` (excluding `node_modules/`, `.next/`, `__pycache__/`, and `settings.json`).
- Add authentication and migrate API to FastAPI/Flask + Gunicorn/Uvicorn if deploying for a team.
