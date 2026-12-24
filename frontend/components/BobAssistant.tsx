"use client";

import { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Minimize2,
  Send,
  Sparkles,
  X,
} from "lucide-react";

declare global {
  interface Window {
    BobCharacter?: {
      draw: (look: Record<string, unknown>, name?: string) => string;
    };
  }
}

type BobMood = "idle" | "happy" | "hmm" | "talking" | "wave";

type BobAssistantProps = {
  externalMood?: "idle" | "escalate" | "it" | "loading";
  onQuickAnalyze?: (text: string) => void;
};

type BubbleReply = {
  title: string;
  body: string;
  actionText?: string;
};

const BASE_LOOK = {
  skin: "#c98f62",
  hair: "swoop",
  hairColor: "#2b1d17",
  eyes: "round",
  eyeColor: "#5a3a22",
  facialHair: "none",
  brows: "natural",
  nose: "small",
  mouth: "smile",
  cheeks: "soft",
  marks: "none",
  earrings: "none",
  headSize: 1,
  build: 1,
  outfit: "hoodie",
  topColor: "#ea580c",
  pattern: "plain",
  accent: "#f97316",
  bottoms: "trousers",
  trousers: "#34507a",
  shoeStyle: "sneakers",
  shoes: "#fff8ea",
  hat: "none",
  hatColor: "#ea580c",
  glasses: "none",
  extra: "none",
  base: "block",
  baseColor: "#334155",
  plate: "BOB",
  pet: "robot",
};

const QUICK_PROMPTS = [
  { label: "Locked out", text: "my password expired and i am locked out cannot login to my account" },
  { label: "Storage full", text: "mailbox storage quota is full cannot receive emails please archive old files" },
  { label: "Admin access", text: "need administrator rights to install developer software for project work" },
  { label: "Laptop issue", text: "laptop power adapter not working screen keeps turning off suddenly" },
];

export default function BobAssistant({
  externalMood = "idle",
  onQuickAnalyze,
}: BobAssistantProps) {
  const [scriptReady, setScriptReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [mood, setMood] = useState<BobMood>("idle");
  const [blink, setBlink] = useState(false);
  const [bobOffset, setBobOffset] = useState(0);
  const [showRobot, setShowRobot] = useState(true);
  const [showShades, setShowShades] = useState(false);
  const [message, setMessage] = useState("");
  const [thinking, setThinking] = useState(false);
  const [reply, setReply] = useState<BubbleReply>({
    title: "Hey! I'm Bob",
    body: "Need help classifying an IT ticket? Describe your issue or tap a quick example below.",
  });

  const svgHostRef = useRef<HTMLDivElement | null>(null);
  const blinkTimerRef = useRef<number | null>(null);

  // Load Bob's authentic SVG renderer & stylesheet once from /public/bob/
  useEffect(() => {
    if (!document.getElementById("bob-character-css")) {
      const link = document.createElement("link");
      link.id = "bob-character-css";
      link.rel = "stylesheet";
      link.href = "/bob/character.css";
      document.head.appendChild(link);
    }

    if (window.BobCharacter) {
      setScriptReady(true);
      return;
    }

    const existing = document.getElementById("bob-character-js") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => setScriptReady(true));
      return;
    }

    const script = document.createElement("script");
    script.id = "bob-character-js";
    script.src = "/bob/character.js";
    script.async = true;
    script.onload = () => setScriptReady(true);
    document.body.appendChild(script);
  }, []);

  // Re-render Bob SVG whenever look options change
  useEffect(() => {
    if (!scriptReady || !svgHostRef.current || !window.BobCharacter) return;
    const look = {
      ...BASE_LOOK,
      pet: showRobot ? "robot" : "none",
      glasses: showShades ? "shades" : "none",
    };
    svgHostRef.current.innerHTML = window.BobCharacter.draw(look, "BOB");
  }, [scriptReady, showRobot, showShades, minimized]);

  // Apply mood & blink classes directly to the injected .bob-svg element
  useEffect(() => {
    const svg = svgHostRef.current?.querySelector(".bob-svg");
    if (!svg) return;
    svg.classList.toggle("blink", blink);
    svg.classList.toggle("happy", mood === "happy");
    svg.classList.toggle("hmm", mood === "hmm");
    svg.classList.toggle("talking", mood === "talking");
    svg.classList.toggle("do-wave", mood === "wave");
  }, [mood, blink, scriptReady, minimized]);

  // Natural blinking loop
  useEffect(() => {
    const schedule = () => {
      const delay = 2200 + Math.random() * 3400;
      blinkTimerRef.current = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), 120);
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      if (blinkTimerRef.current) window.clearTimeout(blinkTimerRef.current);
    };
  }, []);

  // React to main workbench status changes
  useEffect(() => {
    if (externalMood === "loading") {
      setMood("hmm");
    } else if (externalMood === "escalate") {
      setMood("wave");
      setBobOffset(6);
      const t1 = window.setTimeout(() => setBobOffset(-4), 120);
      const t2 = window.setTimeout(() => setBobOffset(0), 260);
      const t3 = window.setTimeout(() => setMood("hmm"), 1800);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    } else if (externalMood === "it") {
      setMood("happy");
      const t = window.setTimeout(() => setMood("idle"), 2000);
      return () => window.clearTimeout(t);
    }
  }, [externalMood]);

  function bounceHead() {
    setBobOffset(9);
    window.setTimeout(() => setBobOffset(-6), 110);
    window.setTimeout(() => setBobOffset(3), 220);
    window.setTimeout(() => setBobOffset(0), 330);
  }

  function handleBobClick() {
    bounceHead();
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setMood("wave");
        window.setTimeout(() => setMood("idle"), 1500);
      }
      return next;
    });
  }

  async function askBob(rawText?: string) {
    const query = (rawText ?? message).trim();
    if (!query) return;
    setMessage("");
    setThinking(true);
    setMood("hmm");
    bounceHead();

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: query }),
      });
      const data = await res.json();

      if (data.escalate) {
        setReply({
          title: "Needs more detail",
          body: data.reason,
        });
        setMood("hmm");
      } else {
        setReply({
          title: `${data.category} (${data.confidence}%)`,
          body: data.ai_advice || data.steps?.[0] || "Check the main panel for troubleshooting steps.",
          actionText: query,
        });
        setMood("happy");
        window.setTimeout(() => setMood("idle"), 2000);
      }
    } catch {
      setReply({
        title: "Backend offline",
        body: "Start app.py on port 8000 so I can classify IT support tickets.",
      });
      setMood("hmm");
    } finally {
      setThinking(false);
    }
  }

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => {
          setMinimized(false);
          setOpen(true);
        }}
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-white border border-orange-300 shadow-md px-3.5 py-2 text-xs font-semibold text-neutral-900 hover:bg-orange-50 transition-colors"
      >
        <MessageCircle className="h-4 w-4 text-orange-600" />
        Show Bob
      </button>
    );
  }

  return (
    <div className="fixed bottom-3 right-4 z-40 flex flex-col items-end gap-2 pointer-events-none">
      {/* Speech / Thought Bubble */}
      {open && (
        <div className="pointer-events-auto w-[300px] sm:w-[325px] rounded-xl bg-white border border-neutral-200 shadow-xl overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-orange-600" />
              <span className="text-xs font-semibold text-neutral-900">
                Bob IT Helper
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowShades((v) => !v)}
                title="Toggle sunglasses"
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  showShades
                    ? "bg-orange-50 border-orange-300 text-orange-700"
                    : "border-neutral-200 text-neutral-500 hover:text-neutral-800"
                }`}
              >
                Shades
              </button>
              <button
                type="button"
                onClick={() => setShowRobot((v) => !v)}
                title="Toggle tiny robot pet"
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  showRobot
                    ? "bg-orange-50 border-orange-300 text-orange-700"
                    : "border-neutral-200 text-neutral-500 hover:text-neutral-800"
                }`}
              >
                Pet
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close bubble"
                className="p-1 text-neutral-400 hover:text-neutral-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3.5 space-y-2.5">
            <div>
              <div className="text-xs font-semibold text-neutral-900">
                {thinking ? "Thinking..." : reply.title}
              </div>
              <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                {thinking
                  ? "Running the IT ticket ML classifier..."
                  : reply.body}
              </p>
            </div>

            {!thinking && reply.actionText && onQuickAnalyze && (
              <button
                type="button"
                onClick={() => onQuickAnalyze(reply.actionText!)}
                className="text-[11px] font-medium text-orange-700 hover:underline"
              >
                Open full triage in main panel &rarr;
              </button>
            )}

            {/* Quick Buttons */}
            <div className="flex flex-wrap gap-1 pt-1 border-t border-neutral-100">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => askBob(qp.text)}
                  className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[10px] font-medium text-neutral-700 hover:border-orange-300 hover:text-orange-700"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            {/* Chat Input */}
            <div className="flex gap-1.5 pt-1">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") askBob();
                }}
                placeholder="Describe an IT ticket..."
                className="flex-1 rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => askBob()}
                disabled={thinking || !message.trim()}
                className="inline-flex items-center justify-center rounded-md bg-orange-600 px-2.5 py-1.5 text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bob Character Stand */}
      <div className="pointer-events-auto flex items-end gap-1 group">
        <button
          type="button"
          onClick={() => setMinimized(true)}
          title="Hide Bob"
          className="mb-3 opacity-0 group-hover:opacity-100 transition-opacity rounded-full bg-white border border-neutral-200 p-1 text-neutral-400 hover:text-neutral-700 shadow-sm"
        >
          <Minimize2 className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={handleBobClick}
          title="Click Bob for quick IT ticket triage"
          className="relative h-[138px] w-[108px] flex items-end justify-center cursor-pointer focus:outline-none select-none"
          style={{
            transform: `rotate(${bobOffset}deg)`,
            transformOrigin: "50% 85%",
            transition: "transform 120ms cubic-bezier(.34,1.56,.64,1)",
          }}
        >
          {!open && (
            <span className="absolute -top-1 left-0 rounded-full bg-white border border-orange-200 shadow-sm px-2 py-0.5 text-[10px] font-mono font-semibold text-orange-700">
              Click Bob
            </span>
          )}
          <div ref={svgHostRef} className="h-full w-auto flex items-end" />
        </button>
      </div>
    </div>
  );
}
