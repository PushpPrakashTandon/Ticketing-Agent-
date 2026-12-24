"use client";

import { useEffect, useState } from "react";
import BobAssistant from "@/components/BobAssistant";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ClipboardList,
  Cpu,
  FolderKanban,
  HardDrive,
  KeyRound,
  Layers,
  Laptop,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  UserCog,
  Users,
} from "lucide-react";

type AiMeta = {
  ai_advice?: string;
  ai_provider?: string;
  ai_model?: string;
  brain_error?: string;
  brain_needs_setup?: boolean;
};

type TriageResult = (
  | {
      mode: "it";
      escalate: false;
      category: string;
      confidence: number;
      priority: "High" | "Medium" | "Low";
      severity: "High" | "Medium" | "Low";
      reason: string;
      steps: string[];
    }
  | {
      mode: "escalate";
      escalate: true;
      reason: string;
    }
) &
  AiMeta;

type HistoryEntry = {
  id: string;
  time: string;
  text: string;
  result: TriageResult;
};

type ChatMessage = { role: "user" | "assistant"; content: string };

type BrainProvider = "none" | "ollama" | "gemini" | "claude";

type AppSettings = {
  userName: string;
  tone: "calm" | "direct" | "coach";
  answerLength: "short" | "medium" | "long";
  brain: {
    provider: BrainProvider;
    geminiModel: string;
    claudeModel: string;
    ollamaModel: string;
    ollamaUrl: string;
  };
};

type TabKey = "assistant" | "settings";

const DEFAULT_SETTINGS: AppSettings = {
  userName: "",
  tone: "calm",
  answerLength: "short",
  brain: {
    provider: "none",
    geminiModel: "gemini-2.5-flash",
    claudeModel: "claude-3-5-haiku-latest",
    ollamaModel: "",
    ollamaUrl: "http://127.0.0.1:11434",
  },
};

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Access: KeyRound,
  "Administrative rights": UserCog,
  "HR Support": Users,
  Hardware: Laptop,
  "Internal Project": FolderKanban,
  Miscellaneous: Layers,
  Purchase: ShoppingBag,
  Storage: HardDrive,
};

const SAMPLE_INCIDENTS = [
  {
    tag: "Access",
    label: "Account locked out",
    text: "my password expired and i am locked out cannot login to my account",
  },
  {
    tag: "Hardware",
    label: "Laptop power adapter issue",
    text: "laptop power adapter not working monitor keeps turning off during work",
  },
  {
    tag: "Storage",
    label: "Mailbox quota full",
    text: "mailbox storage quota is full cannot receive emails please archive old files",
  },
  {
    tag: "HR Support",
    label: "Leave & timesheet update",
    text: "please help update my annual leave and weekly timesheet record in the hr portal",
  },
  {
    tag: "Admin",
    label: "Elevated software access",
    text: "need administrator rights on my laptop to install approved developer tools",
  },
  {
    tag: "Purchase",
    label: "New monitor request",
    text: "requesting approval to purchase a new docking station and monitor cable",
  },
  {
    tag: "Escalate",
    label: "Too short (escalation test)",
    text: "help",
  },
];

const CV_SCORES = [
  { model: "Linear SVM", score: 0.858, best: true },
  { model: "Logistic Regression", score: 0.857, best: false },
  { model: "Naive Bayes", score: 0.6521, best: false },
];

const PROVIDER_META: Record<BrainProvider, { title: string; desc: string }> = {
  none: {
    title: "Built-in Offline ML Engine",
    desc: "Trained calibrated Linear SVM model with transparent priority rules and checklists. Zero API keys required.",
  },
  ollama: {
    title: "Ollama (Local LLM)",
    desc: "Runs privately on your own computer via http://127.0.0.1:11434. Strips reasoning tags automatically.",
  },
  gemini: {
    title: "Google Gemini API",
    desc: "Uses your own Gemini key with automatic retry and backup model failover if a model is busy.",
  },
  claude: {
    title: "Anthropic Claude API",
    desc: "Uses your own Claude API key with retry handling and safe fallback to the ML classifier.",
  },
};

function severityBadgeClass(level: string) {
  if (level === "High") {
    return "bg-red-50 text-red-700 border-red-200";
  }
  if (level === "Medium") {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

function makeTicketId(seq: number) {
  return `INC-${String(2040 + seq).padStart(4, "0")}`;
}

export default function IncidentWorkbench() {
  const [activeTab, setActiveTab] = useState<TabKey>("assistant");

  // Ticket Triage state
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<HistoryEntry | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [ticketSeq, setTicketSeq] = useState(1);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  // Follow-up Chat state (powered by selected AI Brain)
  const [followUp, setFollowUp] = useState("");
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Brain Settings state
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hasKeys, setHasKeys] = useState({ gemini: false, claude: false });
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [claudeKeyInput, setClaudeKeyInput] = useState("");
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [ollamaStatus, setOllamaStatus] = useState<string | null>(null);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) setSettings(data.settings);
        if (data.hasKeys) setHasKeys(data.hasKeys);
      })
      .catch(() => {});
  }, []);

  const wordCount = input.trim() ? input.trim().split(/\s+/).length : 0;

  async function runAnalysis(rawText?: string) {
    const textToAnalyze = (rawText ?? input).trim();
    if (!textToAnalyze) {
      setError("Describe your IT support issue first.");
      return;
    }

    setError(null);
    setLoading(true);
    setCheckedSteps({});
    setChatLog([]);
    setChatError(null);
    setActiveTab("assistant");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToAnalyze }),
      });
      if (!response.ok) throw new Error("Backend error");

      const data: TriageResult = await response.json();
      const entry: HistoryEntry = {
        id: makeTicketId(ticketSeq),
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        text: textToAnalyze,
        result: data,
      };

      setTicketSeq((prev) => prev + 1);
      setActiveTicket(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 8));
    } catch {
      setError(
        "Unable to reach local Python backend (port 8000). Make sure app.py is running."
      );
    } finally {
      setLoading(false);
    }
  }

  async function sendFollowUp() {
    const q = followUp.trim();
    if (!q || !activeTicket) return;

    const nextMessages: ChatMessage[] = [
      ...chatLog,
      { role: "user", content: q },
    ];
    setChatLog(nextMessages);
    setFollowUp("");
    setChatError(null);
    setChatLoading(true);

    const initialAssistant = activeTicket.result.ai_advice
      ? activeTicket.result.ai_advice
      : activeTicket.result.mode === "it"
      ? `Classified into ${activeTicket.result.category} (${activeTicket.result.confidence.toFixed(1)}% confidence, ${activeTicket.result.priority} priority).`
      : `Escalated: ${activeTicket.result.reason}`;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "user", content: activeTicket.text },
            { role: "assistant", content: initialAssistant },
            ...nextMessages,
          ],
          context: activeTicket.result,
        }),
      });
      const data = await res.json();
      if (data.ok && data.text) {
        setChatLog((prev) => [
          ...prev,
          { role: "assistant", content: data.text },
        ]);
      } else {
        setChatError(data.error || "Brain could not respond right now.");
      }
    } catch {
      setChatError("Could not reach /api/chat on port 8000.");
    } finally {
      setChatLoading(false);
    }
  }

  async function detectOllama() {
    setOllamaStatus("Checking local Ollama server...");
    try {
      const urlParam = encodeURIComponent(settings.brain.ollamaUrl);
      const res = await fetch(`/api/ollama/models?url=${urlParam}`);
      const data = await res.json();
      if (data.ok && Array.isArray(data.models) && data.models.length > 0) {
        setOllamaModels(data.models);
        setOllamaStatus(`Found ${data.models.length} local model(s).`);
        if (!settings.brain.ollamaModel) {
          setSettings((prev) => ({
            ...prev,
            brain: { ...prev.brain, ollamaModel: data.models[0] },
          }));
        }
      } else if (data.ok) {
        setOllamaModels([]);
        setOllamaStatus("Ollama is running, but no models are pulled yet.");
      } else {
        setOllamaModels([]);
        setOllamaStatus("Ollama is not reachable on that URL.");
      }
    } catch {
      setOllamaStatus("Could not check Ollama via local backend.");
    }
  }

  async function saveBrainSettings(extraPayload?: Record<string, string>) {
    setSavingSettings(true);
    setSettingsSavedMsg(null);
    try {
      const body: Record<string, unknown> = { settings, ...(extraPayload || {}) };
      if (!extraPayload && geminiKeyInput.trim()) {
        body.geminiKey = geminiKeyInput.trim();
      }
      if (!extraPayload && claudeKeyInput.trim()) {
        body.claudeKey = claudeKeyInput.trim();
      }
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (data.hasKeys) setHasKeys(data.hasKeys);
      setGeminiKeyInput("");
      setClaudeKeyInput("");
      setSettingsSavedMsg("Settings saved to local settings.json.");
    } catch {
      setSettingsSavedMsg("Failed to save settings. Check app.py.");
    } finally {
      setSavingSettings(false);
    }
  }

  function handleClear() {
    setInput("");
    setError(null);
    setActiveTicket(null);
    setCheckedSteps({});
    setChatLog([]);
    setChatError(null);
  }

  const ActiveIcon =
    activeTicket?.result.mode === "it"
      ? CATEGORY_ICONS[activeTicket.result.category] ?? Layers
      : Ticket;

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      {/* Top Header */}
      <header className="border-b border-neutral-200 bg-white sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-md bg-orange-50 border border-orange-200 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-orange-600" strokeWidth={2} />
            </div>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="font-semibold text-sm tracking-tight text-neutral-900 whitespace-nowrap">
                IT Support Ticket Agent
              </span>
              <span className="hidden sm:inline text-xs text-neutral-500 border-l border-neutral-200 pl-2.5 truncate">
                ML Classifier &middot; Priority Rules &middot; Multi-Brain
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-mono text-neutral-700 hover:border-orange-300"
            >
              <Cpu className="h-3.5 w-3.5 text-orange-600" />
              {settings.brain.provider === "none"
                ? "Offline ML"
                : settings.brain.provider}
            </button>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="max-w-6xl mx-auto px-5 flex items-center gap-1 overflow-x-auto">
          {[
            { key: "assistant" as TabKey, label: "Ticket Triage", icon: Ticket },
            { key: "settings" as TabKey, label: "Brain Settings", icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-orange-600 text-neutral-900"
                    : "border-transparent text-neutral-500 hover:text-neutral-800"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? "text-orange-600" : "text-neutral-400"
                  }`}
                />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-7 pb-36">
        {/* ================= TAB 1: TICKET TRIAGE ================= */}
        {activeTab === "assistant" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            <div className="lg:col-span-8 space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                  IT Support Ticket Triage
                </h1>
                <p className="text-sm text-neutral-600 mt-1 max-w-2xl">
                  Submit an IT support ticket to classify it into one of{" "}
                  <strong>8 helpdesk queues</strong> with calibrated ML
                  confidence, keyword-based priority, and troubleshooting steps.
                  Optionally enable Ollama, Gemini, or Claude in{" "}
                  <button
                    type="button"
                    onClick={() => setActiveTab("settings")}
                    className="text-orange-700 font-medium hover:underline"
                  >
                    Brain Settings
                  </button>
                  .
                </p>
              </div>

              {/* Input Box */}
              <section className="border border-neutral-200 rounded-lg bg-white">
                <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-orange-600" />
                    <h2 className="text-sm font-semibold text-neutral-900">
                      Describe Your IT Issue
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-neutral-500">
                    {wordCount} {wordCount === 1 ? "word" : "words"}
                  </span>
                </div>

                <div className="p-4">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        runAnalysis();
                      }
                    }}
                    rows={4}
                    placeholder='e.g. "my password expired and i am locked out cannot login to my account" or "mailbox storage quota is full cannot receive emails"'
                    className="w-full rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100 resize-y"
                  />

                  {error && (
                    <div className="mt-3 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-neutral-500 font-mono">
                      8 IT queues &middot; 60% confidence gate &middot; Ctrl/Cmd+Enter
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClear}
                        disabled={!input && !activeTicket}
                        className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-neutral-500" />
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => runAnalysis()}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                      >
                        {loading ? "Classifying..." : "Classify Ticket"}
                        {!loading && <ArrowUpRight className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Response Panel */}
              <section className="border border-neutral-200 rounded-lg bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/70">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-orange-600" />
                    <h2 className="text-sm font-semibold text-neutral-900">
                      Triage Result
                    </h2>
                  </div>
                  {activeTicket && (
                    <span className="font-mono text-xs text-neutral-500">
                      {activeTicket.id} &middot; {activeTicket.time}
                    </span>
                  )}
                </div>

                {!activeTicket ? (
                  <div className="p-6 text-xs text-neutral-600 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="border border-neutral-200 rounded-md p-3.5 bg-neutral-50/60">
                      <div className="font-mono text-orange-600 font-medium mb-1">
                        01 / ML Classification
                      </div>
                      <p className="leading-relaxed">
                        TF-IDF (unigrams + bigrams) + calibrated Linear SVM
                        trained on 47,837 Kaggle IT tickets (86.81% accuracy).
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-md p-3.5 bg-neutral-50/60">
                      <div className="font-mono text-orange-600 font-medium mb-1">
                        02 / Confidence Gate
                      </div>
                      <p className="leading-relaxed">
                        Low-confidence (&lt;60%), short, or unclear tickets are
                        escalated to human IT support instead of guessed.
                      </p>
                    </div>
                    <div className="border border-neutral-200 rounded-md p-3.5 bg-neutral-50/60">
                      <div className="font-mono text-orange-600 font-medium mb-1">
                        03 / Multi-Brain AI
                      </div>
                      <p className="leading-relaxed">
                        Optional Ollama, Gemini (with failover), or Claude layer
                        adds tailored advice &amp; follow-up Q&amp;A.
                      </p>
                    </div>
                  </div>
                ) : activeTicket.result.escalate ? (
                  <div className="p-6 border-l-4 border-orange-500">
                    <div className="flex items-start gap-3">
                      <div className="h-9 w-9 rounded-md bg-orange-50 border border-orange-200 flex items-center justify-center shrink-0">
                        <AlertTriangle className="h-5 w-5 text-orange-600" />
                      </div>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-orange-700 font-semibold">
                          Safe Escalation
                        </div>
                        <h3 className="text-lg font-semibold text-neutral-900">
                          Escalate to human IT support
                        </h3>
                        <p className="text-sm text-neutral-700 mt-1">
                          {activeTicket.result.reason}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 border-b border-neutral-200">
                      <div className="p-4">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">
                          IT Support Queue
                        </div>
                        <div className="flex items-center gap-2">
                          <ActiveIcon className="h-4 w-4 text-orange-600 shrink-0" />
                          <span className="text-base font-semibold text-neutral-900">
                            {activeTicket.result.category}
                          </span>
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">
                          ML Confidence
                        </div>
                        <div className="flex items-baseline justify-between mb-1.5">
                          <span className="text-base font-semibold font-mono text-neutral-900">
                            {activeTicket.result.confidence.toFixed(1)}%
                          </span>
                          <span className="text-[11px] font-mono text-neutral-500">
                            gate &ge; 60%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-orange-500 rounded-full"
                            style={{
                              width: `${Math.min(
                                100,
                                activeTicket.result.confidence
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1.5">
                          Priority
                        </div>
                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${severityBadgeClass(
                            activeTicket.result.priority
                          )}`}
                        >
                          {activeTicket.result.priority}
                        </span>
                      </div>
                    </div>
                    <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50/50 text-xs text-neutral-700">
                      <span className="font-semibold text-neutral-900">
                        Priority rule:{" "}
                      </span>
                      {activeTicket.result.reason}
                    </div>
                    <div className="p-4 space-y-2">
                      <h3 className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-2">
                        Safe Troubleshooting Steps
                      </h3>
                      {activeTicket.result.steps.map((step, idx) => {
                        const checked = !!checkedSteps[idx];
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setCheckedSteps((p) => ({
                                ...p,
                                [idx]: !p[idx],
                              }))
                            }
                            className={`w-full text-left flex items-start gap-3 rounded-md border p-3 transition-colors ${
                              checked
                                ? "border-orange-200 bg-orange-50/60"
                                : "border-neutral-200 bg-white hover:border-neutral-300"
                            }`}
                          >
                            <span
                              className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? "bg-orange-600 border-orange-600 text-white"
                                  : "border-neutral-300 bg-white"
                              }`}
                            >
                              {checked && (
                                <Check className="h-3 w-3" strokeWidth={3} />
                              )}
                            </span>
                            <span
                              className={`text-sm leading-relaxed ${
                                checked
                                  ? "text-neutral-500 line-through"
                                  : "text-neutral-800"
                              }`}
                            >
                              {step}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* AI Brain Guidance Strip (when Brain enabled) */}
                {activeTicket &&
                  (activeTicket.result.ai_advice ||
                    activeTicket.result.brain_error) && (
                    <div className="border-t border-neutral-200 bg-neutral-50/70 p-4">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-orange-700 font-semibold">
                          <Sparkles className="h-3.5 w-3.5" />
                          AI Brain Advice
                          {activeTicket.result.ai_provider
                            ? ` (${activeTicket.result.ai_provider}: ${activeTicket.result.ai_model})`
                            : ""}
                        </span>
                        {activeTicket.result.brain_needs_setup && (
                          <button
                            type="button"
                            onClick={() => setActiveTab("settings")}
                            className="text-xs font-medium text-orange-700 hover:underline"
                          >
                            Open Brain Settings
                          </button>
                        )}
                      </div>
                      {activeTicket.result.ai_advice ? (
                        <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                          {activeTicket.result.ai_advice}
                        </p>
                      ) : (
                        <p className="text-xs text-amber-800">
                          {activeTicket.result.brain_error}
                        </p>
                      )}
                    </div>
                  )}

                {/* Follow-up Q&A Box (only when a ticket is active & Brain enabled) */}
                {activeTicket && settings.brain.provider !== "none" && (
                  <div className="border-t border-neutral-200 p-4 bg-white space-y-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                      <MessageSquare className="h-3.5 w-3.5 text-orange-600" />
                      Ask Follow-Up ({settings.brain.provider})
                    </div>
                    {chatLog.length > 0 && (
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {chatLog.map((msg, i) => (
                          <div
                            key={i}
                            className={`rounded-md px-3 py-2 text-xs leading-relaxed ${
                              msg.role === "user"
                                ? "bg-orange-50 border border-orange-200 text-neutral-900 ml-8"
                                : "bg-neutral-50 border border-neutral-200 text-neutral-800 mr-8"
                            }`}
                          >
                            <span className="font-mono text-[10px] uppercase text-neutral-500 block mb-0.5">
                              {msg.role === "user" ? "You" : settings.brain.provider}
                            </span>
                            <span className="whitespace-pre-line">{msg.content}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {chatError && (
                      <p className="text-xs text-red-700">{chatError}</p>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={followUp}
                        onChange={(e) => setFollowUp(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") sendFollowUp();
                        }}
                        placeholder="e.g. which details should I attach for the IT team?"
                        className="flex-1 rounded-md border border-neutral-300 px-3 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={sendFollowUp}
                        disabled={chatLoading || !followUp.trim()}
                        className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {chatLoading ? "..." : "Ask"}
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Session History */}
              {history.length > 0 && (
                <section className="border border-neutral-200 rounded-lg bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-neutral-900">
                      Session History
                    </h2>
                    <span className="font-mono text-xs text-neutral-500">
                      {history.length} recent
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 text-neutral-500 font-mono border-b border-neutral-200">
                        <tr>
                          <th className="py-2 px-4 font-medium">ID</th>
                          <th className="py-2 px-4 font-medium">Priority</th>
                          <th className="py-2 px-4 font-medium">Query</th>
                          <th className="py-2 px-4 font-medium">Queue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {history.map((item) => (
                          <tr
                            key={item.id}
                            onClick={() => {
                              setActiveTicket(item);
                              setCheckedSteps({});
                              setChatLog([]);
                              setChatError(null);
                            }}
                            className={`cursor-pointer transition-colors ${
                              activeTicket?.id === item.id
                                ? "bg-orange-50/70"
                                : "hover:bg-neutral-50"
                            }`}
                          >
                            <td className="py-2.5 px-4 font-mono text-neutral-500 whitespace-nowrap">
                              {item.id}
                            </td>
                            <td className="py-2.5 px-4 font-mono uppercase text-[10px] text-orange-700 whitespace-nowrap">
                              {item.result.escalate
                                ? "Escalate"
                                : item.result.priority}
                            </td>
                            <td className="py-2.5 px-4 text-neutral-800 max-w-[240px] truncate">
                              {item.text}
                            </td>
                            <td className="py-2.5 px-4 text-neutral-900 font-medium whitespace-nowrap">
                              {item.result.escalate
                                ? "Human Support"
                                : item.result.category}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            {/* Right Sidebar */}
            <aside className="lg:col-span-4 space-y-6">
              <section className="border border-neutral-200 rounded-lg bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50/70">
                  <h2 className="text-sm font-semibold text-neutral-900">
                    Try Example Tickets
                  </h2>
                </div>
                <div className="divide-y divide-neutral-200">
                  {SAMPLE_INCIDENTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => {
                        setInput(sample.text);
                        runAnalysis(sample.text);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-orange-50/60 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-900 group-hover:text-orange-700">
                          {sample.label}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                          {sample.tag}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5 line-clamp-1">
                        {sample.text}
                      </p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="border border-neutral-200 rounded-lg bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50/70">
                  <h2 className="text-sm font-semibold text-neutral-900">
                    Model Summary
                  </h2>
                </div>
                <div className="p-4 space-y-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <Activity className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-neutral-900">
                        IT ML Model (47,837 Tickets)
                      </div>
                      <p className="text-neutral-500 font-mono">
                        86.81% acc &middot; 0.8670 Macro F1
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Layers className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-neutral-900">
                        8 Helpdesk Categories
                      </div>
                      <p className="text-neutral-500">
                        Access, Admin rights, HR Support, Hardware, Internal
                        Project, Miscellaneous, Purchase, Storage.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Cpu className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-neutral-900">
                        Pluggable AI Brain Layer
                      </div>
                      <p className="text-neutral-500">
                        Optional Ollama, Gemini (retry + failover), or Claude
                        with atomic settings store.
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-neutral-200 pt-3 space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                      5-Fold CV (Macro F1)
                    </div>
                    {CV_SCORES.map((c) => (
                      <div key={c.model}>
                        <div className="flex justify-between mb-1">
                          <span
                            className={
                              c.best
                                ? "font-semibold text-neutral-900"
                                : "text-neutral-600"
                            }
                          >
                            {c.model}
                          </span>
                          <span className="font-mono text-neutral-700">
                            {c.score.toFixed(4)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              c.best ? "bg-orange-600" : "bg-neutral-300"
                            }`}
                            style={{ width: `${c.score * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </aside>
          </div>
        )}

        {/* ================= TAB 2: BRAIN SETTINGS ================= */}
        {activeTab === "settings" && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                AI Brain &amp; Response Settings
              </h1>
              <p className="text-sm text-neutral-600 mt-1">
                Keep the IT ML classifier offline, or optionally connect Ollama
                (local), Gemini (with backup failover), or Claude for tailored
                troubleshooting advice and follow-up Q&amp;A.
              </p>
            </div>

            {/* Provider Picker */}
            <section className="border border-neutral-200 rounded-lg bg-white p-5 space-y-4">
              <div className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Select Provider
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(["none", "ollama", "gemini", "claude"] as BrainProvider[]).map(
                  (prov) => {
                    const selected = settings.brain.provider === prov;
                    return (
                      <button
                        key={prov}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            brain: { ...prev.brain, provider: prov },
                          }))
                        }
                        className={`text-left rounded-md border p-3.5 transition-colors ${
                          selected
                            ? "border-orange-500 bg-orange-50/50"
                            : "border-neutral-200 bg-white hover:border-neutral-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-neutral-900">
                            {PROVIDER_META[prov].title}
                          </span>
                          {selected && (
                            <span className="h-2 w-2 rounded-full bg-orange-600" />
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                          {PROVIDER_META[prov].desc}
                        </p>
                      </button>
                    );
                  }
                )}
              </div>

              {/* Provider-specific Fields */}
              {settings.brain.provider === "ollama" && (
                <div className="border-t border-neutral-200 pt-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Ollama URL
                      </label>
                      <input
                        value={settings.brain.ollamaUrl}
                        onChange={(e) =>
                          setSettings((p) => ({
                            ...p,
                            brain: { ...p.brain, ollamaUrl: e.target.value },
                          }))
                        }
                        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Ollama Model
                      </label>
                      {ollamaModels.length > 0 ? (
                        <select
                          value={settings.brain.ollamaModel}
                          onChange={(e) =>
                            setSettings((p) => ({
                              ...p,
                              brain: { ...p.brain, ollamaModel: e.target.value },
                            }))
                          }
                          className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-mono"
                        >
                          {ollamaModels.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={settings.brain.ollamaModel}
                          onChange={(e) =>
                            setSettings((p) => ({
                              ...p,
                              brain: { ...p.brain, ollamaModel: e.target.value },
                            }))
                          }
                          placeholder="e.g. llama3.2"
                          className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={detectOllama}
                      className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-orange-600" />
                      Detect Installed Models
                    </button>
                    {ollamaStatus && (
                      <span className="text-xs text-neutral-600">
                        {ollamaStatus}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {settings.brain.provider === "gemini" && (
                <div className="border-t border-neutral-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Gemini Model (with failover)
                    </label>
                    <input
                      value={settings.brain.geminiModel}
                      onChange={(e) =>
                        setSettings((p) => ({
                          ...p,
                          brain: { ...p.brain, geminiModel: e.target.value },
                        }))
                      }
                      className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-xs font-semibold text-neutral-700 mb-1">
                      <span>Gemini API Key</span>
                      {hasKeys.gemini && (
                        <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                          Saved
                        </span>
                      )}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={geminiKeyInput}
                        onChange={(e) => setGeminiKeyInput(e.target.value)}
                        placeholder={
                          hasKeys.gemini
                            ? "Enter new key to replace"
                            : "AIza..."
                        }
                        className="flex-1 rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                      />
                      {hasKeys.gemini && (
                        <button
                          type="button"
                          onClick={() => saveBrainSettings({ geminiKey: "" })}
                          className="rounded-md border border-neutral-200 px-2.5 text-xs text-red-700 hover:bg-red-50"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {settings.brain.provider === "claude" && (
                <div className="border-t border-neutral-200 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Claude Model
                    </label>
                    <input
                      value={settings.brain.claudeModel}
                      onChange={(e) =>
                        setSettings((p) => ({
                          ...p,
                          brain: { ...p.brain, claudeModel: e.target.value },
                        }))
                      }
                      className="w-full rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-xs font-semibold text-neutral-700 mb-1">
                      <span>Claude API Key</span>
                      {hasKeys.claude && (
                        <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                          Saved
                        </span>
                      )}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={claudeKeyInput}
                        onChange={(e) => setClaudeKeyInput(e.target.value)}
                        placeholder={
                          hasKeys.claude
                            ? "Enter new key to replace"
                            : "sk-ant-..."
                        }
                        className="flex-1 rounded-md border border-neutral-300 px-3 py-2 text-xs font-mono"
                      />
                      {hasKeys.claude && (
                        <button
                          type="button"
                          onClick={() => saveBrainSettings({ claudeKey: "" })}
                          className="rounded-md border border-neutral-200 px-2.5 text-xs text-red-700 hover:bg-red-50"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Response Style */}
            <section className="border border-neutral-200 rounded-lg bg-white p-5 space-y-4">
              <div className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Response Style
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Your Name (optional)
                  </label>
                  <input
                    value={settings.userName}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, userName: e.target.value }))
                    }
                    placeholder="e.g. Vivek"
                    className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Tone
                  </label>
                  <select
                    value={settings.tone}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        tone: e.target.value as "calm" | "direct" | "coach",
                      }))
                    }
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="calm">Calm &amp; reassuring</option>
                    <option value="direct">Direct &amp; action-first</option>
                    <option value="coach">Helpdesk lead / coach</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Answer Length
                  </label>
                  <select
                    value={settings.answerLength}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        answerLength: e.target.value as
                          | "short"
                          | "medium"
                          | "long",
                      }))
                    }
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="short">Short (&lt; 80 words)</option>
                    <option value="medium">Medium (&lt; 160 words)</option>
                    <option value="long">Detailed (&lt; 280 words)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-neutral-500">
                  {settingsSavedMsg ||
                    "Keys are saved locally in settings.json and never returned in API responses."}
                </span>
                <button
                  type="button"
                  onClick={() => saveBrainSettings()}
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Bob Head SVG assistant living in the bottom-right corner */}
      <BobAssistant
        externalMood={
          loading
            ? "loading"
            : activeTicket?.result.mode === "escalate"
            ? "escalate"
            : activeTicket?.result.mode === "it"
            ? "it"
            : "idle"
        }
        onQuickAnalyze={(text) => {
          setInput(text);
          runAnalysis(text);
        }}
      />
    </div>
  );
}
