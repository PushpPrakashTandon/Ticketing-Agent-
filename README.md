# IT Support Ticket Triage Agent (ML + Pluggable AI Brain)

A complete **IT Support Ticket Triage Agent** built on a real Kaggle IT ticketing dataset. For the full developer & user guide (architecture, tech stack, API reference, ML metrics, and troubleshooting), see **[DOCUMENTATION.md](./DOCUMENTATION.md)**.

Combining:
1. **Trained IT Support ML Classifier (`train.py` + `model.joblib`)** — TF-IDF (unigrams + bigrams) + `LinearSVC(C=0.5, class_weight="balanced")` + 5-fold sigmoid calibration on **47,837 Kaggle IT tickets** (**86.81% accuracy**, **0.8670 Macro F1**, 8 IT categories, 60% confidence escalation gate).
2. **Transparent Priority & Troubleshooting Engine (`agent.py`)** — Keyword-based priority assignment (`High`, `Medium`, `Low`) plus safe troubleshooting checklists for each category.
3. **Pluggable Multi-Brain AI Layer (`brain.py` + `settings_store.py`)** — Optional AI advice and follow-up Q&A:
   - **Offline / Built-in (`none`):** Default, zero API key required.
   - **Ollama (Local LLM):** Detects installed models via `/api/tags`, strips `<think>...</think>` blocks.
   - **Google Gemini API:** Retry with jittered backoff + cooldown-aware backup model failover.
   - **Anthropic Claude API:** Clean retry & friendly error messages (`401`/`404`/`429`/`5xx`).
   - **Safe Atomic Settings Store:** Schema-validated `merge()`/`clean()`, atomic `.tmp -> os.replace` writes, `0600` file permissions (on POSIX), and masked `hasKeys` API responses.

---

## Project Structure

```text
TicketingAgewnt/
├── data/all_tickets_processed_improved_v3.csv   # Real Kaggle dataset (47,837 IT tickets)
├── train.py                                     # Trains, tunes, calibrates & saves model.joblib
├── brain.py                                     # Multi-provider AI Brain (None/Ollama/Gemini/Claude)
├── settings_store.py                            # Atomic schema-validated config & key store
├── agent.py                                     # Terminal CLI + shared IT ML triage logic
├── app.py                                       # Local HTTP API server (port 8000)
├── test_agent.py                                # Automated unittest suite (10 tests)
├── model.joblib                                 # Saved calibrated Linear SVM model
├── confusion_matrix.png                         # IT classifier confusion matrix
├── requirements.txt                             # pandas, scikit-learn, matplotlib, joblib
└── frontend/                                    # Next.js + React + Tailwind CSS UI (port 3000)
```

---

## How to Run

### 1. Run Unit Tests
```bash
python test_agent.py
```

### 2. Full Web Application
Terminal 1 (Python API server):
```bash
python app.py
```
Terminal 2 (Next.js frontend):
```bash
cd frontend
npm install
npm run build
npm run start
```
Open: **http://127.0.0.1:3000**

Tabs:
- **Ticket Triage** — Classify IT support tickets, view ML confidence & priority, follow troubleshooting checklist, optional AI advice & follow-up chat
- **Brain Settings** — Select `Offline`, `Ollama`, `Gemini`, or `Claude`, adjust Tone/Length, manage API keys safely

### 3. Terminal CLI
```bash
python agent.py
```
Commands: any IT issue description, `brain`, or `exit`.

---

## Real IT ML Model Results (9,568 Held-Out Tickets)
- **8 Categories:** `Access`, `Administrative rights`, `HR Support`, `Hardware`, `Internal Project`, `Miscellaneous`, `Purchase`, `Storage`
- **5-Fold CV (Macro F1):** Linear SVM `0.8580`, Logistic Regression `0.8570`, Multinomial Naive Bayes `0.6521`
- **Best Params:** `{'clf__C': 0.5, 'tfidf__min_df': 3}` (`0.8601` 3-fold CV Macro F1)
- **Test Accuracy:** **`86.81%`** | **Test Macro F1:** **`0.8670`**

---

## Limitations
- API keys stored locally use `0600` file permissions on POSIX systems (not OS keychain encryption); environment variables (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) are also supported and take priority.
- Tickets below the 60% confidence gate or with too few known IT terms are escalated instead of guessed.
