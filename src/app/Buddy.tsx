"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  ChevronRight,
  Mic,
  Square,
  X,
  RotateCcw,
  Copy,
  Check,
  Package,
  Wallet,
  ClipboardCheck,
  Ruler,
} from "lucide-react";
import { localReply } from "./buddyLocal";
import type { Product } from "./catalog";
import { privateQuestion, MAX_QUESTION, onDevice } from "./buddyAI";
import { startVoice, browserRecognizer } from "./voice";

type Message = {
  text: string;
  mine?: boolean;
  source?: string;
  page?: string;
  label?: string;
  id?: string;
  external?: string;
};
function Face() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 44"
      width="38"
      height="38"
      fill="none"
    >
      <rect x="6" y="16" width="32" height="23" rx="11" fill="#fffaf1" />
      <rect x="10" y="21" width="24" height="13" rx="6.5" fill="#20201c" />
      <path
        d="M17 26v3m10-3v3"
        stroke="#ffce86"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path d="M7 16a15 13 0 0 1 30 0" fill="#f4ae44" />
      <path
        d="M19 13 18 5q0-2 2-2h4q2 0 2 2l-1 8"
        fill="#ffcb71"
        stroke="#27261d"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <rect x="3" y="15" width="38" height="4.5" rx="2.25" fill="#ffc465" />
    </svg>
  );
}

function Handoff({
  question,
  t,
}: {
  question: string;
  t: (en: string, hi: string) => string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="nb-handoff">
      <a
        rel="noreferrer noopener"
        target="_blank"
        href={"https://chatgpt.com/?q=" + encodeURIComponent(question)}
      >
        {t("Ask in ChatGPT", "ChatGPT में पूछें")} <ArrowUpRight size={16} />
      </a>
      {typeof navigator !== "undefined" && navigator.clipboard && (
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(question);
              setCopied(true);
            } catch {
              setFailed(true);
            }
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied
            ? t("Copied", "कॉपी हुआ")
            : failed
              ? t("Select your question to copy", "सवाल चुनकर कॉपी करें")
              : t("Copy question", "सवाल कॉपी करें")}
        </button>
      )}
    </div>
  );
}

type UI = {
  t: (en: string, hi: string) => string;
  go: (page: string, id?: string) => void;
  lang: string;
  user: { id: string };
  page: string;
  aiReady?: boolean;
  catalog?: Product[];
  rates?: Record<string, number>;
  records: Array<{
    id: string;
    client: string;
    kind: string;
    status: string;
    events: unknown[];
    due: number;
    paid: number;
    locked: boolean;
  }>;
};

export default function Buddy({ ui }: { ui: UI }) {
  const { t, lang, go } = ui;
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  const request = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, busy] = useState(false);
  const [hearing, listen] = useState(false);
  const [hint, hintText] = useState("");
  const name = t("Nirmaan Buddy", "निर्माण बडी");
  const shortcuts = [
    [Package, t("Track my order", "मेरा ऑर्डर कहाँ है?")],
    [Wallet, t("My balance due", "मेरा बकाया")],
    [ClipboardCheck, t("My pending approvals", "मेरी मंज़ूरियाँ")],
    [Ruler, t("Site visit fee", "साइट विज़िट की फीस")],
  ] as const;
  useEffect(
    () => () => {
      request.current?.abort();
      cancel.current?.();
    },
    [],
  );
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, loading]);
  useEffect(() => {
    if (dialog.current?.open) dialog.current.close();
  }, [ui.page]);

  const stop = () => {
    cancel.current?.();
    cancel.current = null;
    request.current?.abort();
    request.current = null;
    busy(false);
    hintText("");
  };
  function dictate() {
    if (hearing) {
      cancel.current?.();
      return;
    }
    hintText("");
    const Voice = browserRecognizer();
    const unavailable = t(
      "Use the mic on your keyboard or type here.",
      "कीबोर्ड का माइक इस्तेमाल करें या टाइप करें।",
    );
    if (!Voice) {
      hintText(unavailable);
      input.current?.focus();
      return;
    }
    const prefix = draft.trim() ? draft.trim() + " " : "";
    listen(true);
    try {
      cancel.current = startVoice(Voice, {
        lang,
        maxLength: MAX_QUESTION - prefix.length,
        update: (words) => setDraft((prefix + words).slice(0, MAX_QUESTION)),
        finish: (issue) => {
          listen(false);
          if (issue)
            hintText(
              issue === "permission"
                ? t(
                    "Allow microphone access or type your question.",
                    "माइक की अनुमति दें या अपना सवाल लिखें।",
                  )
                : unavailable,
            );
        },
      });
    } catch {
      listen(false);
      hintText(unavailable);
    }
  }
  const add = (m: Message) => setMessages((prev) => [...prev.slice(-39), m]);
  async function ask(question: string) {
    const q = question.trim();
    if (!q || request.current || hearing) return;
    hintText("");
    setDraft("");
    const own = ui.records
      .filter((r) => r.client === ui.user.id)
      .map(({ id, kind, status, events, due, paid, locked }) => ({
        id,
        kind,
        status,
        events,
        due,
        paid,
        locked,
      }));
    const reply = localReply(q, lang, own, ui.catalog ?? [], ui.rates);
    if (!reply && privateQuestion(q)) {
      hintText(
        t(
          "Remove private details such as OTPs, passwords and contact numbers.",
          "OTP, पासवर्ड और फ़ोन नंबर जैसी निजी जानकारी हटा दें।",
        ),
      );
      return;
    }
    add({ mine: true, text: q });
    if (reply) {
      add(reply);
      return;
    }
    busy(true);
    const controller = new AbortController();
    request.current = controller;
    const signal = controller.signal;
    const deadline = setTimeout(() => controller.abort(), 25000);
    let answer: string | undefined;
    let source = "OpenAI";
    try {
      if (ui.aiReady) {
        const response = await fetch("/api/buddy", {
          method: "POST",
          cache: "no-store",
          signal,
          headers: { "Content-Type": "application/json", "x-ns-client": "1" },
          body: JSON.stringify({ question: q, lang }),
        });
        if (response.ok)
          answer = ((await response.json()) as { answer: string }).answer;
      }
      if (!answer && !signal.aborted) {
        source = t("On-device AI", "डिवाइस का AI");
        answer = (await onDevice(q, signal)) || undefined;
      }
    } catch {
    } finally {
      clearTimeout(deadline);
      if (request.current === controller) {
        request.current = null;
        busy(false);
        if (answer) add({ text: answer, source });
        else
          add({
            text: t(
              "I can’t answer this here right now. Tap below to send just this question to ChatGPT in a new tab.",
              "अभी मैं यहाँ इसका जवाब नहीं दे सकता। नीचे बटन दबाने पर सिर्फ़ यह सवाल नए टैब में ChatGPT को भेजा जाएगा।",
            ),
            external: q,
          });
      }
    }
  }
  const micLabel = hearing
    ? t("Stop listening", "सुनना रोकें")
    : t("Dictate question", "सवाल बोलें");
  return (
    <>
      <button
        type="button"
        className="nb-fab"
        title={name}
        aria-label={name}
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          if (log.current) log.current.scrollTop = log.current.scrollHeight;
        }}
      >
        <Face />
      </button>
      <dialog
        ref={dialog}
        className="nb-dialog"
        aria-labelledby="nb-title"
        onClose={stop}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="nb-inner">
          <header>
            <Face />
            <div>
              <h2 id="nb-title">{name}</h2>
              <span>{t("Your project assistant", "आपका प्रोजेक्ट सहायक")}</span>
            </div>
            {messages.length > 0 && (
              <button
                aria-label={t("New chat", "नई चैट")}
                title={t("New chat", "नई चैट")}
                onClick={() => {
                  stop();
                  setMessages([]);
                  setDraft("");
                  input.current?.focus();
                }}
              >
                <RotateCcw size={18} />
              </button>
            )}
            <button
              aria-label={t("Close", "बंद करें")}
              onClick={() => dialog.current?.close()}
            >
              <X size={22} />
            </button>
          </header>
          <div
            ref={log}
            className="nb-log"
            role="log"
            aria-live="polite"
            aria-label={name}
          >
            <div className="nb-greet">
              <h3>{t("Namaste! How can I help?", "नमस्ते! क्या जानना चाहेंगे?")}</h3>
              <p>
                {t(
                  "Ask about your work, bills or orders, or type a question of your own.",
                  "अपने काम, बिल या ऑर्डर की जानकारी लें या अपना कोई सवाल पूछें।",
                )}
              </p>
            </div>
            <div className="nb-shortcuts">
              {shortcuts.map(([Icon, q]) => (
                <button
                  type="button"
                  key={q}
                  disabled={hearing || loading}
                  onClick={() => void ask(q)}
                >
                  <Icon size={19} />
                  {q}
                </button>
              ))}
            </div>
            {messages.map((m, i) => (
              <div key={i} className={m.mine ? "nb-msg nb-mine" : "nb-msg"}>
                {m.source && <small>{m.source}</small>}
                {m.text}
                {m.page && (
                  <button
                    type="button"
                    onClick={() => {
                      dialog.current?.close();
                      go(m.page!, m.id);
                    }}
                  >
                    {m.label}
                    <ChevronRight size={16} />
                  </button>
                )}
                {m.external && <Handoff question={m.external} t={t} />}
              </div>
            ))}
            {loading && (
              <span className="nb-thinking">
                {t("Thinking…", "सोच रहा हूँ…")}
              </span>
            )}
          </div>
          <footer>
            {(hint || hearing) && (
              <div role="status">
                {hearing ? t("Listening…", "सुन रहा हूँ…") : hint}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(draft);
              }}
            >
              <textarea
                ref={input}
                rows={1}
                aria-label={t("Ask Nirmaan Buddy", "निर्माण बडी से पूछें")}
                maxLength={MAX_QUESTION}
                readOnly={hearing}
                placeholder={t("Ask a question…", "अपना सवाल पूछें…")}
                value={draft}
                enterKeyHint="send"
                onChange={(e) => {
                  setDraft(e.target.value);
                  hintText("");
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void ask(draft);
                  }
                }}
              />
              <button
                type="button"
                aria-pressed={hearing}
                aria-label={micLabel}
                title={micLabel}
                onClick={dictate}
                disabled={loading}
              >
                {hearing ? (
                  <Square fill="currentColor" size={15} />
                ) : (
                  <Mic size={21} />
                )}
              </button>
              <button
                disabled={loading || !draft.trim() || hearing}
                aria-label={t("Send", "भेजें")}
              >
                <ArrowUp size={23} />
              </button>
            </form>
            <small>
              {ui.aiReady
                ? t(
                    "General questions go to OpenAI. Keep private details out.",
                    "सामान्य सवाल OpenAI को जाते हैं। निजी जानकारी न लिखें।",
                  )
                : t(
                    "Keep passwords, OTPs and bank details private.",
                    "पासवर्ड, OTP या बैंक की जानकारी न लिखें।",
                  )}
            </small>
          </footer>
        </div>
      </dialog>
    </>
  );
}
