"use client";
import { nsText } from "./nsCode";

import {
  useState,
  useEffect,
  useRef,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { providerNames, rupees as money, type Checkout } from "./gateway";
import { isPaiseAmount, type Invoice } from "./gst";
import { freeOver, paise } from "./checkout";
import "./order-payment.css";
import GstInvoice from "./GstInvoice";
import { defaultRates } from "./rates";
import { browserRecognizer, startVoice, type VoiceIssue } from "./voice";
import {
  Plus,
  LockKeyhole,
  FileText,
  MessagesSquare,
  ClipboardCheck,
  Clock,
  Paperclip,
  Camera,
  ImagePlus,
  Mic,
  Square,
  Check,
  FolderOpen,
  MapPin,
  Wallet,
  Package,
  Ruler,
  Wrench,
  Armchair,
  HardHat,
  LifeBuoy,
  FileCheck,
  Search,
  Send,
  X,
  ReceiptText,
  FilePenLine,
  Truck,
} from "lucide-react";

type T = (en: string, hi: string) => string;
type PaymentUI = {
  t: T;
  busy: boolean;
  mutate: (
    action: "event",
    payload: Record<string, unknown>,
  ) => Promise<boolean>;
};
type NSItem = {
  id: string;
  type: string;
  body: string;
  at: number;
  staff: boolean;
  file?: string;
  filename?: string;
  amount?: number;
  ref?: string;
  status?: string;
};
type NSRecord = {
  checkout?: Checkout[];
  taxOrder?: boolean;
  shopOrder?: boolean;
  freightPending?: boolean;
  freight?: number | null;
  itemsTotal?: number;
  orderTotal?: number | null;
  invoice?: Invoice;
  id: string;
  kind: string;
  title: string;
  status: string;
  address?: {
    label: string;
    line: string;
    city: string;
    pin: string;
  };
  parent?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  taxId?: string;
  locked?: boolean;
  created: number;
  events: NSItem[];
  details?: Record<string, string>;
  paid: number;
  due: number;
  credit: number;
  amount: number;
};
const kinds: Record<string, [string, string, typeof Plus]> = {
  new: ["Project", "प्रोजेक्ट", FolderOpen],
  order: ["Material order", "सामान का ऑर्डर", Package],
  visit: ["Site visit", "साइट विज़िट", MapPin],
  labour: ["Skilled labour", "कारीगर", HardHat],
  service: ["Service", "सर्विस", Ruler],
  furniture: ["Custom furniture", "कस्टम फ़र्नीचर", Armchair],
  contractor: ["Contractor", "ठेकेदार", Wrench],
  help: ["Support", "सहायता", LifeBuoy],
};
const nameOf = (r: NSRecord, t: T) => {
  const [en, hi] = kinds[r.kind] || ["Request", "अनुरोध"];
  return t(en, hi);
};
export const statusHi: Record<string, string> = {
  New: "नया",
  Placed: "दर्ज",
  "In review": "समीक्षा में",
  Open: "खुला",
  Received: "प्राप्त",
  Requested: "अनुरोध मिला",
  Pending: "प्रतीक्षा में",
  Submitted: "दर्ज",
  Confirmed: "पुष्टि हुई",
  "Site visit": "साइट विज़िट",
  Quotation: "कोटेशन",
  Agreement: "एग्रीमेंट",
  "3D design": "3D डिज़ाइन",
  "Work started": "काम शुरू",
  Supervision: "सुपरविज़न",
  Handover: "हैंडओवर",
  Completed: "पूरा हुआ",
  Packed: "पैक हुआ",
  Dispatched: "भेज दिया",
  Delivered: "डिलीवर हुआ",
  Cancelled: "रद्द",
};
const label = (v: string, t: T) => t(v, statusHi[v] || v);
const pipeline = (kind: string) => {
  if (kind === "order")
    return ["Confirmed", "Packed", "Dispatched", "Delivered"];
  if (kind === "help") return ["Confirmed", "Completed"];
  if (kind === "labour")
    return ["Confirmed", "Work started", "Supervision", "Completed"];
  return [
    "Confirmed",
    "Site visit",
    "Quotation",
    "Agreement",
    "3D design",
    "Work started",
    "Supervision",
    "Handover",
    "Completed",
  ];
};
const entryName = (type: string, t: T) =>
  (
    ({
      update: t("Progress update", "प्रगति की जानकारी"),
      chat: t("Message", "मैसेज"),
      quote: t("Quotation", "कोटेशन"),
      agreement: t("Agreement", "एग्रीमेंट"),
      design: t("3D design", "3D डिज़ाइन"),
      drawing: t("Drawing", "ड्रॉइंग"),
      approve: t("Approved", "मंज़ूर हुआ"),
      revise: t("Changes requested", "बदलाव माँगे"),
      invoice: t("Payment request", "भुगतान का अनुरोध"),
      receipt: t("Payment received", "भुगतान मिला"),
      credit: t("Visit credit", "विज़िट समायोजन"),
      create: t("Request submitted", "अनुरोध दर्ज हुआ"),
    }) as Record<string, string>
  )[type] || type;
const needsDecision = ["quote", "agreement", "design", "drawing"];
const decisions = (r: NSRecord, e: NSItem) =>
  r.events.find(
    (a) => a.ref === e.id && ["approve", "revise"].includes(a.type),
  );
const pending = (r: NSRecord) =>
  r.status === "Cancelled"
    ? []
    : r.events.filter(
        (e) => needsDecision.includes(e.type) && !decisions(r, e),
      );
const awaitingFreight = (r: NSRecord) =>
  !!(r.shopOrder && r.freightPending && r.status !== "Cancelled");
// Historical records created before rate snapshots used the original flat fees.
const visitFee = (r: NSRecord) => r.amount || defaultRates.visit;
const designFee = (r: NSRecord) => {
  const snapshot = Number(r.details?.["3D fee"]);
  return Number.isSafeInteger(snapshot) && snapshot > 0
    ? snapshot
    : defaultRates.design;
};
const designRecord = (r: NSRecord) =>
  r.kind === "new" ||
  r.kind === "visit" ||
  (r.kind === "service" && r.details?.service === "3D design");
const stamp = (v: number, t: T, time = true) =>
  v
    ? new Date(v).toLocaleString(t("en-IN", "hi-IN"), {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
        ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      })
    : "";
const final = (r: NSRecord) =>
  ["Delivered", "Completed", "Cancelled"].includes(r.status);
const updated = (r: NSRecord) => r.events.at(-1)?.at || r.created;
const fname = (k: string, t: T) =>
  (
    ({
      date: t("Date", "तारीख"),
      slot: t("Time", "समय"),
      scope: t("Scope", "काम"),
      notes: t("Notes", "नोट्स"),
      trade: t("Trade", "ट्रेड"),
      service: t("Service", "सेवा"),
      area: t("Area", "क्षेत्रफल"),
      items: t("Items", "सामान"),
      "Items total": t("Items total", "सामान का कुल मूल्य"),
      "Order total": t("Order total", "ऑर्डर की कुल राशि"),
      Transport: t("Transport", "ट्रांसपोर्ट"),
      "Place of supply": t("Place of supply", "आपूर्ति का स्थान"),
      budget: t("Budget", "बजट"),
      days: t("Days", "दिन"),
      workers: t("Workers", "कारीगर"),
      "3D fee": t("3D design fee", "3D डिज़ाइन फ़ीस"),
      "Rate per worker per day": t(
        "Rate per worker per day",
        "प्रति कारीगर प्रतिदिन",
      ),
      "Estimated total": t("Estimated total", "कुल अनुमान"),
      "Starting fee": t("Starting fee", "शुरुआती फ़ीस"),
      qty: t("Quantity", "मात्रा"),
      description: t("Description", "विवरण"),
      quantity: t("Quantity", "मात्रा"),
      size: t("Size", "आकार"),
      material: t("Material", "सामग्री"),
      type: t("Type", "प्रकार"),
    }) as Record<string, string>
  )[k] ||
  k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (a) => a.toUpperCase());

function Badge({ r, t }: { r: NSRecord; t: T }) {
  return (
    <span
      className={
        "pr-badge" +
        (r.locked || r.status === "Cancelled"
          ? " pr-grey"
          : final(r)
            ? " pr-green"
            : "")
      }
    >
      {r.locked ? (
        <>
          <LockKeyhole size={12} />
          {t("Locked", "लॉक")}
        </>
      ) : (
        label(r.status, t)
      )}
    </span>
  );
}
function Row({
  r,
  ui,
  staff = false,
  fin = false,
}: {
  r: NSRecord;
  ui: any;
  staff?: boolean;
  fin?: boolean;
}) {
  const t: T = ui.t,
    Icon = kinds[r.kind]?.[2] || FolderOpen,
    n = pending(r).length;
  return (
    <button
      className="pr-row"
      onClick={() => ui.go(staff ? "manage" : "record", r.id)}
    >
      <span className="pr-ico">
        <Icon size={21} />
      </span>
      <span className="pr-main">
        <strong>
          {r.shopOrder ? nameOf(r, t) : nsText(r.title || nameOf(r, t))}
        </strong>
        <small>
          {staff && r.clientName ? r.clientName + " · " : ""}
          {r.id} · {stamp(updated(r), t, false)}
        </small>
        {fin ? (
          <small>
            {t("Paid", "भुगतान")} {money(r.paid)}
            {r.credit > 0
              ? " · " +
                t("Visit credit", "विज़िट समायोजन") +
                " " +
                money(r.credit)
              : ""}
          </small>
        ) : (
          !!n && (
            <span className="pr-require">
              {staff
                ? t("Awaiting client", "क्लाइंट की प्रतीक्षा")
                : t("Review needed", "मंज़ूरी बाकी")}{" "}
              · {n}
            </span>
          )
        )}
      </span>
      <span className="pr-side">
        {!fin && <Badge r={r} t={t} />}
        {awaitingFreight(r) ? (
          <small>{t("Transport pending", "भाड़ा तय होना बाकी")}</small>
        ) : r.due > 0 ? (
          <b>
            {money(r.due)} <small>{t("due", "बाकी")}</small>
          </b>
        ) : fin ? (
          <span className="pr-badge pr-green">
            {t("No dues", "कोई बकाया नहीं")}
          </span>
        ) : null}
      </span>
    </button>
  );
}
function Att({ e, t }: { e: NSItem; t: T }) {
  if (!e.file || !/^(?:\/(?!\/)|https:\/\/)/i.test(e.file)) return null;
  const photo = /\.(?:jpe?g|png|webp)$/i.test(e.filename || e.file);
  return (
    <a className="pr-file" href={e.file} target="_blank" rel="noreferrer">
      {photo && (
        <img
          loading="lazy"
          src={e.file}
          alt={e.filename || t("Site photo", "साइट फ़ोटो")}
        />
      )}
      <span>
        <Paperclip size={15} />
        {e.filename || t("Open attachment", "फ़ाइल देखें")}
      </span>
    </a>
  );
}
function Balances({ rows, t }: { rows: NSRecord[]; t: T }) {
  const sum = (field: "paid" | "due" | "credit") =>
    rows.reduce((total, item) => total + paise(item[field] || 0), 0) / 100;
  return (
    <div className="pr-balances">
      <div>
        <span>{t("Amount due", "बकाया")}</span>
        <strong>{money(sum("due"))}</strong>
      </div>
      <div>
        <span>{t("Paid", "भुगतान")}</span>
        <strong>{money(sum("paid"))}</strong>
      </div>
      <div>
        <span>{t("Visit credit", "विज़िट समायोजन")}</span>
        <strong>{money(sum("credit"))}</strong>
      </div>
    </div>
  );
}

function Directory({
  ui,
  rows,
  staff,
}: {
  ui: any;
  rows: NSRecord[];
  staff: boolean;
}) {
  const t: T = ui.t,
    board = ui.page,
    project = board === "projects",
    fin = board === "money",
    order = board === "orders";
  const [filter, choose] = useState(""),
    [q, search] = useState("");
  const title = project
    ? t("My projects", "मेरे प्रोजेक्ट")
    : fin
      ? t("My money", "मेरा हिसाब")
      : order
        ? t("My orders", "मेरे ऑर्डर")
        : staff
          ? t("Client requests", "ग्राहकों के अनुरोध")
          : t("My activity", "मेरी गतिविधि");
  const list = rows.filter((r) =>
    project
      ? r.kind === "new"
      : fin
        ? !!(r.due || r.paid || r.credit || r.amount)
        : order
          ? !["new", "help"].includes(r.kind)
          : true,
  );
  const options = project
    ? [
        ["active", t("Active", "चालू")],
        ["closed", t("Completed", "पूरे हुए")],
        ["locked", t("Locked", "लॉक")],
      ]
    : fin
      ? [
          ["due", t("Payment due", "बकाया")],
          ["paid", t("Paid", "भुगतान")],
        ]
      : [
          ...(staff
            ? [
                ["active", t("Active", "चालू")],
                ["pending", t("Awaiting approval", "मंज़ूरी बाकी")],
              ]
            : []),
          ...Object.keys(kinds)
            .filter((k) => list.some((r) => r.kind === k))
            .map((k) => [k, t(kinds[k][0], kinds[k][1])]),
        ];
  const filtered = list
    .filter((r) => {
      if (
        q.trim() &&
        ![
          r.title,
          nsText(r.title || ""),
          r.id,
          r.clientName,
          r.clientPhone,
          r.address?.line,
          r.address?.city,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      )
        return false;
      return (
        !filter ||
        (filter === "active"
          ? !r.locked && !final(r)
          : filter === "closed"
            ? final(r)
            : filter === "locked"
              ? r.locked
              : filter === "pending"
                ? pending(r).length
                : filter === "paid"
                  ? r.paid > 0
                  : filter === "due"
                    ? r.due > 0
                    : r.kind === filter)
      );
    })
    .sort((a, b) => updated(b) - updated(a));
  return (
    <>
      <div className="pr-split">
        <h1>{title}</h1>
        {project && (
          <button className="btn gold" onClick={() => ui.go("new")}>
            <Plus size={17} />
            {t("New project", "नया प्रोजेक्ट")}
          </button>
        )}
      </div>
      {fin && <Balances t={t} rows={list} />}
      {(list.length > 3 || staff) && (
        <label className="pr-search">
          <Search size={19} />
          <input
            type="search"
            aria-label={t("Search", "खोजें")}
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder={
              staff
                ? t("Client, phone, title or ID", "ग्राहक, फ़ोन, नाम या ID")
                : t("Search by name or ID", "नाम या ID से खोजें")
            }
          />
        </label>
      )}
      {!!list.length && (
        <div className="pr-chips">
          {[["", t("All", "सभी")], ...options].map(([key, title]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => choose(key)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {filtered.length ? (
        <section className="pr-rows">
          {filtered.map((r) => (
            <Row key={r.id} r={r} ui={ui} fin={fin} staff={staff} />
          ))}
        </section>
      ) : (
        <section className="card pr-empty">
          {fin ? <Wallet /> : project ? <FolderOpen /> : <Package />}
          <h3>
            {list.length
              ? t("No matching records", "कोई परिणाम नहीं मिला")
              : project
                ? t("Plan your first project", "अपना पहला प्रोजेक्ट शुरू करें")
                : fin
                  ? t("No bills or payments yet", "अभी कोई बिल या भुगतान नहीं है")
                  : staff
                    ? t("No client requests yet", "अभी कोई अनुरोध नहीं है")
                    : t(
                        "No orders or bookings yet",
                        "अभी कोई ऑर्डर या बुकिंग नहीं है",
                      )}
          </h3>
          {list.length ? (
            <button
              className="btn alt"
              onClick={() => {
                choose("");
                search("");
              }}
            >
              {t("Clear filters", "फ़िल्टर हटाएँ")}
            </button>
          ) : project ? (
            <p>
              {t(
                "Your visit, drawings, approvals and site updates stay together here.",
                "साइट विज़िट, ड्रॉइंग, मंज़ूरी और काम की जानकारी यहाँ एक साथ रहेंगी।",
              )}
            </p>
          ) : !fin && !staff ? (
            <button className="btn alt" onClick={() => ui.go("book")}>
              {t("Explore services", "सेवाएँ देखें")}
            </button>
          ) : null}
        </section>
      )}
      {fin && (
        <p className="pr-hint">
          {t(
            "Open a record for bills and receipts. Send a payment reference in its chat for verification by Nirmaan Sena.",
            "बिल और रसीद के लिए रिकॉर्ड चुनें। भुगतान की पुष्टि के लिए उसी चैट में ट्रांज़ैक्शन रेफ़रेंस भेजें।",
          )}
        </p>
      )}
    </>
  );
}

const photoTypes = "image/png,image/jpeg,image/webp";
const fileTypes = photoTypes + ",application/pdf";
const messageLimit = 1800;

function useDictation(
  ui: { lang: string; t: T; toast: (text: string) => void },
  draft: string,
  write: (text: string) => void,
) {
  const t: T = ui.t;
  const [listening, setListening] = useState(false);
  const active = useRef<{ stop: () => void; original: string } | null>(null);
  useEffect(() => {
    if (!listening) return;
    function onVisibilityChange() {
      if (document.hidden) active.current?.stop();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      active.current?.stop();
    };
  }, [ui.lang, listening]);

  function finish(issue?: VoiceIssue) {
    active.current = null;
    setListening(false);
    if (!issue) return;
    const hints = {
      unsupported: t(
        "Voice typing isn't supported here. Type your message instead.",
        "यहाँ वॉइस टाइपिंग उपलब्ध नहीं है। मैसेज टाइप करें।",
      ),
      permission: t(
        "Allow microphone access or type your message.",
        "माइक की अनुमति दें या मैसेज टाइप करें।",
      ),
      silent: t(
        "No speech detected. Try again or type your message.",
        "आवाज़ नहीं सुनाई दी। फिर बोलें या मैसेज टाइप करें।",
      ),
      network: t(
        "Check your connection or type your message.",
        "इंटरनेट जाँचें या मैसेज टाइप करें।",
      ),
      unavailable: t(
        "Voice typing is unavailable. Type your message instead.",
        "वॉइस टाइपिंग काम नहीं कर रही। मैसेज टाइप करें।",
      ),
    };
    ui.toast(hints[issue]);
  }

  function toggle() {
    if (active.current) return active.current.stop();
    const Engine = browserRecognizer();
    if (!Engine) return finish("unsupported");
    const prefix = draft && !/\s$/.test(draft) ? draft + " " : draft;
    if (prefix.length >= messageLimit)
      return ui.toast(t("Message is full.", "मैसेज की सीमा पूरी हो गई है।"));
    setListening(true);
    try {
      // The recognizer replaces interim words. Always build on the original draft.
      const session = { original: draft, stop: () => {} };
      active.current = session;
      session.stop = startVoice(Engine, {
        lang: ui.lang,
        maxLength: messageLimit - prefix.length,
        update: (words) => write(prefix + words),
        finish,
      });
    } catch {
      finish("unavailable");
    }
  }

  function cancel() {
    const session = active.current;
    if (!session) return;
    session.stop();
    write(session.original);
  }
  return { listening, toggle, cancel };
}

function Composer({
  ui,
  r,
  staff,
  chat,
}: {
  ui: any;
  r: NSRecord;
  staff: boolean;
  chat: boolean;
}) {
  const t: T = ui.t;
  const [mode, setMode] = useState(chat ? "chat" : "update"),
    [file, setFile] = useState<File | undefined>(),
    [body, write] = useState(""),
    [amount, price] = useState(""),
    [status, stage] = useState("");
  const [saving, setSaving] = useState(false);
  const num = ["invoice", "receipt", "quote"].includes(mode);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const { listening, toggle, cancel } = useDictation(ui, body, write);
  const [preview, setPreview] = useState("");
  const disabled = ui.busy || saving || listening;
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);
  function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0];
    e.target.value = "";
    if (!next) return;
    if (!next.size || next.size > 5 * 1024 * 1024)
      return ui.toast(
        t(
          "Choose a non-empty file up to 5 MB.",
          "खाली फ़ाइल न चुनें। अधिकतम साइज़ 5 MB है।",
        ),
      );
    const allowPDF = e.target === picker.current;
    if (!(allowPDF ? fileTypes : photoTypes).split(",").includes(next.type))
      return ui.toast(
        allowPDF
          ? t("Choose a JPG, PNG, WebP or PDF.", "JPG, PNG, WebP या PDF चुनें।")
          : t("Choose a JPG, PNG or WebP photo.", "JPG, PNG या WebP फ़ोटो चुनें।"),
      );
    setPreview(
      chat && next.type.startsWith("image/") ? URL.createObjectURL(next) : "",
    );
    setFile(next);
  }
  function reset() {
    write("");
    stage("");
    price("");
    setFile(undefined);
    setPreview("");
  }
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (disabled) return;
    if (!body.trim() && !(file && chat))
      return ui.toast(t("Add a description.", "विवरण लिखें।"));
    if (
      mode === "receipt" &&
      !window.confirm(
        t(
          "Confirm that Nirmaan Sena has received ",
          "पुष्टि करें कि निर्माण सेना को ",
        ) +
          money(Number(amount)) +
          t(" against this record.", " का भुगतान मिल चुका है।"),
      )
    )
      return;
    setSaving(true);
    try {
      const ok = await ui.mutate("event", {
        id: r.id,
        staff,
        type: mode,
        body: body.trim() || file?.name,
        ...(file ? { file } : {}),
        ...(num && amount ? { amount: Number(amount) } : {}),
        ...(status && mode === "update" ? { status } : {}),
      });
      if (ok) reset();
    } finally {
      setSaving(false);
    }
  };
  const count = r.events.filter((e) => e.type === "design").length;
  const hint =
    mode === "receipt"
      ? t("Bank or UPI transaction reference", "बैंक या UPI ट्रांज़ैक्शन रेफ़रेंस")
      : chat
        ? t("Message…", "मैसेज लिखें…")
        : mode === "invoice"
          ? t("What is this payment for?", "यह भुगतान किसलिए है?")
          : t("Add details for the customer", "क्लाइंट के लिए विवरण दें");
  return (
    <form
      onSubmit={onSubmit}
      onKeyDown={(e) => {
        if (listening && e.key === "Escape") cancel();
      }}
      className={"card pr-form " + (chat ? "pr-chatbox" : "")}
    >
      {!chat && (
        <>
          <h3>{t("Send to client", "क्लाइंट को भेजें")}</h3>
          <label className="field">
            {t("Type", "प्रकार")}
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                reset();
              }}
            >
              {[
                "update",
                "quote",
                "agreement",
                "design",
                "drawing",
                "invoice",
                "receipt",
              ]
                .filter((v) => !(r.taxOrder || r.shopOrder) || v !== "invoice")
                .filter(
                  (v) =>
                    !r.shopOrder ||
                    v !== "receipt" ||
                    (!r.freightPending && r.due > 0),
                )
                .map((v) => (
                  <option key={v} value={v}>
                    {entryName(v, t)}
                  </option>
                ))}
            </select>
          </label>
          {mode === "update" && (
            <label className="field">
              {t("Next stage", "अगला चरण")}
              <select value={status} onChange={(e) => stage(e.target.value)}>
                <option value="">
                  {t("Keep current stage", "मौजूदा चरण रखें")}
                </option>
                {[...pipeline(r.kind), "Cancelled"].map((s) => (
                  <option value={s} key={s}>
                    {label(s, t)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {num && (
            <label className="field">
              {t("Amount (₹)", "राशि (₹)")}{" "}
              {mode === "quote" ? t("· optional", "· वैकल्पिक") : ""}
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                max={mode === "receipt" && r.shopOrder ? r.due : 1000000000}
                step="0.01"
                required={mode !== "quote"}
                value={amount}
                onChange={(e) => price(e.target.value)}
              />
            </label>
          )}
          {r.kind === "visit" && num && (
            <p className="pr-hint">
              {t(
                `The ${money(visitFee(r))} visit fee is already billed. Confirm a verified payment here using Payment received.`,
                `${money(visitFee(r))} की विज़िट फ़ीस बिल में पहले से शामिल है। भुगतान की पुष्टि के बाद यहाँ ‘भुगतान मिला’ चुनें।`,
              )}
            </p>
          )}
          {mode === "invoice" && designRecord(r) && (
            <button
              className="pr-link"
              type="button"
              onClick={() => {
                price(String(designFee(r)));
                write(
                  t(
                    "3D design including 3 approval rounds",
                    "3D डिज़ाइन और मंज़ूरी के तीन राउंड",
                  ),
                );
              }}
            >
              {t("Use 3D fee", "3D फ़ीस चुनें")} · {money(designFee(r))}
            </button>
          )}
          {mode === "design" && (
            <p className="pr-hint">
              {t("3D designs shared", "भेजे गए 3D डिज़ाइन")} · {count}/3
            </p>
          )}
          {mode === "receipt" && (
            <p className="pr-hint">
              {t(
                "Record only a verified payment. This entry changes the client’s balance.",
                "पुष्टि के बाद ही भुगतान दर्ज करें। इससे क्लाइंट का बकाया बदलेगा।",
              )}
            </p>
          )}
        </>
      )}
      <div className="pr-inputs">
        <textarea
          aria-label={hint}
          placeholder={hint}
          rows={chat ? 2 : 3}
          maxLength={messageLimit}
          value={body}
          readOnly={listening || saving}
          onChange={(e) => write(e.target.value)}
          required={!file || !chat}
        />
        <input
          aria-label={t("Attachment", "फ़ाइल")}
          type="file"
          hidden
          ref={picker}
          accept={fileTypes}
          onChange={pickFile}
        />
        {chat && (
          <>
            <input
              type="file"
              hidden
              ref={gallery}
              accept={photoTypes}
              onChange={pickFile}
            />
            <input
              type="file"
              hidden
              ref={camera}
              capture="environment"
              accept="image/*"
              onChange={pickFile}
            />
          </>
        )}
        {file && (
          <button
            className="pr-link pr-picked"
            type="button"
            disabled={saving}
            aria-label={t("Remove attachment", "फ़ाइल हटाएँ") + " " + file.name}
            onClick={() => {
              setFile(undefined);
              setPreview("");
            }}
          >
            {preview ? <img src={preview} alt="" /> : <Paperclip size={17} />}
            <span>{file.name}</span>
            <X size={18} />
          </button>
        )}
        {listening && (
          <div className="pr-split pr-dictation">
            <span role="status">{t("Listening…", "सुन रहे हैं…")}</span>
            <button type="button" className="pr-link" onClick={cancel}>
              {t("Cancel dictation", "बोलकर लिखना रद्द करें")}
            </button>
          </div>
        )}
        <div className={chat ? "pr-chat-tools" : "pr-split"}>
          {chat && (
            <>
              <button
                type="button"
                aria-pressed={listening}
                disabled={!listening && disabled}
                onClick={toggle}
                aria-label={
                  listening
                    ? t("Stop dictation", "बोलकर लिखना रोकें")
                    : t("Voice typing", "बोलकर लिखें")
                }
              >
                {listening ? (
                  <Square size={19} fill="currentColor" />
                ) : (
                  <Mic size={19} />
                )}
                {listening ? t("Stop", "रोकें") : t("Speak", "बोलें")}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => gallery.current?.click()}
              >
                <ImagePlus size={19} /> {t("Photo", "फ़ोटो")}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => camera.current?.click()}
              >
                <Camera size={19} /> {t("Camera", "कैमरा")}
              </button>
            </>
          )}
          <button
            className={chat ? undefined : "pr-link"}
            type="button"
            disabled={disabled}
            onClick={() => picker.current?.click()}
          >
            <Paperclip size={18} />
            {chat ? t("File", "फ़ाइल") : t("Photo or PDF", "फ़ोटो या PDF")}
          </button>
          <button
            type="submit"
            className="btn"
            disabled={disabled || (!body.trim() && !file)}
          >
            <Send size={16} />
            {saving ? t("Sending…", "भेज रहे हैं…") : t("Send", "भेजें")}
          </button>
        </div>
      </div>
    </form>
  );
}

function Entry({
  ui,
  r,
  e,
  staff,
}: {
  ui: any;
  r: NSRecord;
  e: NSItem;
  staff: boolean;
}) {
  const t: T = ui.t;
  const [editing, edit] = useState(false),
    [body, write] = useState("");
  const approval = needsDecision.includes(e.type),
    done = decisions(r, e);
  const linked = e.ref ? r.events.find((item) => item.id === e.ref) : null;
  async function reply(type: "approve" | "revise") {
    const approved = type === "approve";
    if (
      approved &&
      !window.confirm(
        t(
          "Approve this item? Your decision will be saved to the project.",
          "इसे मंज़ूर करें? आपका निर्णय प्रोजेक्ट में दर्ज होगा।",
        ),
      )
    )
      return;
    const ok = await ui.mutate("event", {
      id: r.id,
      staff: false,
      type,
      ref: e.id,
      body: approved
        ? entryName(e.type, t) + " · " + t("Approved", "मंज़ूर")
        : body.trim(),
    });
    if (ok) {
      edit(false);
      write("");
    }
  }
  return (
    <article className="pr-entry card">
      <div className="pr-split">
        <strong>
          {entryName(e.type, t)}
          {e.status ? " · " + label(e.status, t) : ""}
        </strong>
        {approval && (
          <span
            className={
              "pr-badge" + (done?.type === "approve" ? " pr-green" : "")
            }
          >
            {done
              ? entryName(done.type, t)
              : r.status === "Cancelled"
                ? t("Cancelled", "रद्द")
                : t("In review", "समीक्षा में")}
          </span>
        )}
      </div>
      <small>
        {e.staff
          ? t("Nirmaan Sena", "निर्माण सेना")
          : staff
            ? t("Client", "क्लाइंट")
            : t("You", "आप")}{" "}
        · {stamp(e.at, t)}
      </small>
      {linked && (
        <p className="pr-parent">
          {entryName(linked.type, t)} · {linked.body.slice(0, 120)}
        </p>
      )}
      {e.body && <p className="pr-body">{e.body}</p>}
      {!!e.amount && <strong className="pr-amt">{money(e.amount)}</strong>}
      <Att e={e} t={t} />
      {e.type === "design" && designRecord(r) && r.status !== "Cancelled" && (
        <p className="pr-hint">
          {t(
            `The ${money(designFee(r))} 3D design fee includes three approval rounds. Approving a design does not charge you.`,
            `${money(designFee(r))} की 3D डिज़ाइन फ़ीस में मंज़ूरी के तीन राउंड शामिल हैं। डिज़ाइन मंज़ूर करने पर अपने आप कोई भुगतान नहीं होगा।`,
          )}
        </p>
      )}
      {!r.locked &&
        r.status !== "Cancelled" &&
        !staff &&
        approval &&
        !done &&
        (editing ? (
          <form
            className="pr-form"
            onSubmit={(event) => {
              event.preventDefault();
              void reply("revise");
            }}
          >
            <label className="field">
              {t("What should we change?", "क्या बदलना है?")}
              <textarea
                required
                maxLength={1400}
                value={body}
                onChange={(ev) => write(ev.target.value)}
              />
            </label>
            <div className="pr-pair">
              <button disabled={ui.busy || !body.trim()} className="btn">
                {t("Send request", "अनुरोध भेजें")}
              </button>
              <button
                type="button"
                className="btn alt"
                onClick={() => edit(false)}
              >
                {t("Cancel", "रद्द करें")}
              </button>
            </div>
          </form>
        ) : (
          <>
            {e.type === "agreement" && (
              <p className="pr-hint">
                {t(
                  "Review the attached terms before confirming. The paid visit fee is adjusted against the next bill after agreement.",
                  "पुष्टि से पहले शर्तें पढ़ें। एग्रीमेंट होने के बाद चुकाई गई विज़िट फ़ीस अगले बिल में समायोजित होगी।",
                )}
              </p>
            )}
            <div className="pr-pair">
              <button
                className="btn"
                disabled={ui.busy}
                onClick={() => reply("approve")}
              >
                <Check size={17} />
                {t("Approve", "मंज़ूर करें")}
              </button>
              <button
                className="btn alt"
                disabled={ui.busy}
                onClick={() => edit(true)}
              >
                {t("Request changes", "बदलाव माँगें")}
              </button>
            </div>
          </>
        ))}
    </article>
  );
}

function OrderBill({
  ui,
  r,
  staff,
}: {
  ui: PaymentUI;
  r: NSRecord;
  staff: boolean;
}) {
  const t: T = ui.t;
  const [fee, setFee] = useState("");
  const [saving, setSaving] = useState(false);
  const goods = r.itemsTotal ?? r.amount;
  const items = Object.entries(r.details || {}).filter(([name]) =>
    name.includes(" · "),
  );
  const cancelled = r.status === "Cancelled";
  const pending = awaitingFreight(r);
  const charge = Number(fee);
  const maximum = (paise(1e9) - paise(goods)) / 100;
  const valid = isPaiseAmount(charge) && charge > 0 && charge <= maximum;
  const preview = (paise(goods) + paise(charge)) / 100;
  const address = [r.address?.line, r.address?.city, r.address?.pin]
    .filter(Boolean)
    .join(", ");
  async function confirmFee(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pending || !staff || !valid || saving || ui.busy || r.locked) return;
    setSaving(true);
    try {
      await ui.mutate("event", {
        id: r.id,
        staff: true,
        type: "freight",
        amount: charge,
      });
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="card pr-checkout pr-order-bill">
      <h3>
        <Package size={20} />
        {t("Order summary", "ऑर्डर का विवरण")}
      </h3>
      {!!items.length && (
        <details>
          <summary>
            {t("View items", "सामान देखें")} ({items.length})
          </summary>
          {items.map(([name, line]) => (
            <p key={name}>
              {nsText(name)}
              <br />
              <strong>{line}</strong>
            </p>
          ))}
        </details>
      )}
      <dl>
        <div>
          <dt>
            {r.taxOrder
              ? t("Items incl. GST", "GST सहित सामान")
              : t("Items subtotal", "सामान का कुल मूल्य")}
          </dt>
          <dd>{money(goods)}</dd>
        </div>
        <div>
          <dt>{t("Transport", "ट्रांसपोर्ट")}</dt>
          <dd>
            {pending ? (
              t("Awaiting quote", "भाड़ा तय होना बाकी")
            ) : r.freight === 0 && goods > freeOver ? (
              <span className="pr-green">{t("Free", "मुफ़्त")}</span>
            ) : r.freight != null ? (
              money(r.freight)
            ) : (
              "—"
            )}
          </dd>
        </div>
        {r.orderTotal != null && (r.paid > 0 || cancelled) && (
          <div>
            <dt>{t("Order total", "ऑर्डर की कुल राशि")}</dt>
            <dd>{money(r.orderTotal)}</dd>
          </div>
        )}
        {r.paid > 0 && (
          <div>
            <dt>{t("Paid", "भुगतान हो चुका है")}</dt>
            <dd>{money(r.paid)}</dd>
          </div>
        )}
        {!pending && (
          <div className="pr-order-due">
            <dt>
              {cancelled
                ? t("Order cancelled", "ऑर्डर रद्द")
                : r.due === 0
                  ? t("Paid in full", "पूरा भुगतान हो गया")
                  : r.paid > 0
                    ? t("Amount due", "बकाया राशि")
                    : t("Total to pay", "कुल भुगतान राशि")}
            </dt>
            <dd>{money(r.due)}</dd>
          </div>
        )}
      </dl>
      {address && (
        <small className="pr-address">
          <MapPin size={16} />
          {address}
        </small>
      )}
      {pending && staff && !r.locked && (
        <form onSubmit={confirmFee} className="pr-form">
          <label className="field">
            {t("Transport charge only (₹)", "केवल ट्रांसपोर्ट का शुल्क (₹)")}
            <input
              type="number"
              inputMode="decimal"
              required
              step="0.01"
              min="0.01"
              max={maximum}
              value={fee}
              placeholder="0.00"
              onChange={(e) => setFee(e.target.value)}
              disabled={saving || ui.busy}
            />
          </label>
          <div className="pr-split" aria-live="polite">
            {t("Total including transport", "ट्रांसपोर्ट सहित कुल राशि")}
            <strong>{valid ? money(preview) : "—"}</strong>
          </div>
          <button
            className="btn gold"
            type="submit"
            disabled={saving || ui.busy || !valid}
          >
            <Truck size={18} />
            {saving
              ? t("Saving…", "सेव हो रहा है…")
              : t("Confirm fee and issue bill", "भाड़ा तय करके बिल भेजें")}
          </button>
        </form>
      )}
      {pending && !staff && (
        <div className="pr-freight-note" role="status">
          <Truck size={20} />
          <p>
            {t(
              `Our team will confirm the charge for this address. You can review the total here before you pay. Transport is free on orders over ${money(freeOver)}.`,
              `टीम इस पते के लिए भाड़ा तय करेगी। आप भुगतान से पहले यहीं पूरी राशि देख सकेंगे। ${money(freeOver)} से ज़्यादा के ऑर्डर पर ट्रांसपोर्ट मुफ़्त है।`,
            )}
          </p>
        </div>
      )}
    </section>
  );
}

function RequestPaymentLink({ ui, r }: { ui: PaymentUI; r: NSRecord }) {
  const t: T = ui.t;
  const [sending, setSending] = useState(false);
  const [sentFor, setSentFor] = useState<number>();
  // A saved request stays visible after reopening the order or changing language.
  const en = `Please send me the official payment link for ${money(r.due)}.`;
  const hi = `कृपया ${money(r.due)} के भुगतान के लिए आधिकारिक लिंक भेजें।`;
  const sent =
    sentFor === r.due ||
    r.events.some(
      (e) => e.type === "chat" && !e.staff && (e.body === en || e.body === hi),
    );
  async function request() {
    if (sent || sending || ui.busy) return;
    setSending(true);
    try {
      if (await ui.mutate("event", { type: "chat", id: r.id, body: t(en, hi) }))
        setSentFor(r.due);
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="card pr-checkout">
      <h3>
        <Wallet size={20} />
        {t("Payment link", "पेमेंट लिंक")}
      </h3>
      {sent ? (
        <p role="status">
          {t(
            "Your request was sent to Nirmaan Sena. Check this order’s chat for a reply.",
            "आपका अनुरोध निर्माण सेना को भेज दिया गया है। जवाब के लिए इस ऑर्डर की चैट देखें।",
          )}
        </p>
      ) : (
        <>
          <small>
            {t(
              "Online payment is not available for this order yet. Ask Nirmaan Sena for a payment link in the order chat.",
              "इस ऑर्डर का ऑनलाइन भुगतान अभी उपलब्ध नहीं है। ऑर्डर की चैट में निर्माण सेना से पेमेंट लिंक माँगें।",
            )}
          </small>
          <button
            type="button"
            className="btn gold"
            onClick={request}
            disabled={sending || ui.busy}
          >
            <Send size={17} />
            {sending
              ? t("Sending…", "भेज रहे हैं…")
              : t("Request payment link", "पेमेंट लिंक माँगें")}
          </button>
        </>
      )}
    </section>
  );
}

function RecordView({
  ui,
  r,
  rows,
  staff,
}: {
  ui: any;
  r: NSRecord;
  rows: NSRecord[];
  staff: boolean;
}) {
  const t: T = ui.t;
  const [section, show] = useState<string>(
    staff && ui.section && ui.section !== "info"
      ? ui.section
      : awaitingFreight(r) ||
          (!staff &&
            r.due > 0 &&
            (r.shopOrder || (r.taxOrder && r.checkout?.length)))
        ? "pay"
        : "info",
  );
  const thread = useRef<HTMLDivElement>(null);
  const chat = r.events.filter((e) => e.type === "chat"),
    n = pending(r).length;
  const stages = pipeline(r.kind),
    step = stages.indexOf(r.status);
  const ids = rows.filter((a) => a.parent === r.id || a.id === r.parent);
  const isProject = r.kind === "new",
    isVisit = r.kind === "visit";
  const canPay =
    r.due > 0 && !r.locked && !r.freightPending && r.status !== "Cancelled";
  const detail = Object.entries(r.details || {}).filter(
    ([key, v]) =>
      v && typeof v !== "object" && !["addressId", "parent"].includes(key),
  );
  const tabs: [string, string, typeof Plus][] = [
    ["info", t("Details", "विवरण"), ClipboardCheck],
    ["chat", t("Chat", "चैट"), MessagesSquare],
    [
      "approve",
      t("Approvals", "मंज़ूरियाँ") + (n ? " (" + n + ")" : ""),
      FileCheck,
    ],
    ["docs", t("Files", "फ़ाइलें"), FileText],
    [
      "pay",
      r.shopOrder ? t("Payment", "भुगतान") : t("Money", "भुगतान"),
      ReceiptText,
    ],
    ["updates", t("History", "इतिहास"), Clock],
  ];
  const list = [...r.events]
    .reverse()
    .filter((e) =>
      section === "approve"
        ? needsDecision.includes(e.type) ||
          ["approve", "revise"].includes(e.type)
        : section === "docs"
          ? !!e.file
          : section === "pay"
            ? ["invoice", "receipt", "credit"].includes(e.type)
            : section === "updates"
              ? e.type !== "chat"
              : false,
    );
  useEffect(() => {
    if (section === "chat" && thread.current)
      thread.current.scrollTop = thread.current.scrollHeight;
  }, [section, chat.length]);
  function tab(v: string) {
    show(v);
  }
  const onLock = () => {
    if (
      !r.locked &&
      !window.confirm(
        t(
          "Lock this project? You can still view the records. Unlock it to receive team updates and payment confirmations.",
          "प्रोजेक्ट लॉक करें? रिकॉर्ड दिखते रहेंगे। टीम के अपडेट और भुगतान की पुष्टि पाने के लिए इसे अनलॉक करना होगा।",
        ),
      )
    )
      return;
    void ui.mutate("lock", { id: r.id, locked: !r.locked });
  };
  return (
    <>
      <div className="pr-split">
        <small className="pr-key">
          {nameOf(r, t)} · {r.id}
        </small>
        <Badge r={r} t={t} />
      </div>
      <div className="pr-title">
        <h1>{r.shopOrder ? nameOf(r, t) : nsText(r.title || nameOf(r, t))}</h1>
        <small>
          {stamp(r.created, t, false)}
          {staff && r.clientName ? " · " + r.clientName : ""}
          {staff && r.clientPhone ? " · " + r.clientPhone : ""}
        </small>
      </div>
      <div className="pr-chips pr-tabs">
        {tabs.map(([key, heading, Icon]) => (
          <button
            key={key}
            aria-pressed={section === key}
            onClick={() => tab(key)}
          >
            <Icon size={16} />
            {heading}
          </button>
        ))}
      </div>
      {r.locked && (
        <div className="pr-lock">
          <LockKeyhole size={17} />
          {staff
            ? t(
                "The client must unlock this project before you can send updates or confirm payments.",
                "अपडेट भेजने या भुगतान की पुष्टि करने से पहले क्लाइंट को प्रोजेक्ट अनलॉक करना होगा।",
              )
            : t(
                "Unlock this project to receive team updates and payment confirmations.",
                "टीम के अपडेट और भुगतान की पुष्टि के लिए प्रोजेक्ट अनलॉक करें।",
              )}
          {!staff && (
            <button className="pr-link" onClick={onLock} disabled={ui.busy}>
              {t("Unlock", "अनलॉक")}
            </button>
          )}
        </div>
      )}
      {section === "info" && (
        <>
          {!!n && (
            <button className="pr-attention" onClick={() => tab("approve")}>
              <FilePenLine size={19} />
              {staff
                ? t("Awaiting client approval", "क्लाइंट की मंज़ूरी बाकी")
                : t("Review pending items", "मंज़ूरी के लिए देखें")}{" "}
              · {n}
            </button>
          )}
          {awaitingFreight(r) ? (
            <button className="pr-money-link" onClick={() => tab("pay")}>
              <span>
                <Truck size={19} />
                {staff
                  ? t("Set transport charge", "ट्रांसपोर्ट शुल्क तय करें")
                  : t("Transport pending", "भाड़ा तय होना बाकी")}
              </span>
              {t("View bill", "बिल देखें")}
            </button>
          ) : (
            !!(r.due || r.paid || r.amount || r.credit) &&
            r.kind !== "help" && (
              <button className="pr-money-link" onClick={() => tab("pay")}>
                <span>
                  <Wallet size={19} />
                  {t("Amount due", "बकाया")}
                </span>
                <strong>{money(r.due)}</strong>
              </button>
            )
          )}
          {r.invoice && <GstInvoice invoice={r.invoice} t={t} />}
          {staff && !r.locked && r.status !== "Cancelled" && (
            <Composer ui={ui} staff r={r} chat={false} />
          )}
          <div className="card pr-entry">
            <div className="pr-split">
              <h3>
                {r.kind === "order"
                  ? t("Order tracking", "ऑर्डर की स्थिति")
                  : t("Progress", "प्रगति")}
              </h3>
              <button className="pr-link" onClick={() => tab("updates")}>
                {t("View history", "इतिहास")}
              </button>
            </div>
            {r.status === "Cancelled" ? (
              <p>{t("Cancelled", "रद्द")}</p>
            ) : (
              <ol className="pr-track">
                {[
                  t("Request received", "अनुरोध मिला"),
                  ...stages.map((x) => label(x, t)),
                ].map((v, i) => (
                  <li
                    key={i}
                    className={
                      i === step + 1 ? "pr-current" : i <= step ? "pr-done" : ""
                    }
                  >
                    <span>{i <= step ? <Check size={13} /> : null}</span>
                    {v}
                  </li>
                ))}
              </ol>
            )}
            {r.events.some((e) => e.type === "update") && (
              <p className="pr-parent">
                {[...r.events].reverse().find((e) => e.type === "update")?.body}
              </p>
            )}
            <div className="pr-pair">
              <button className="btn" onClick={() => tab("chat")}>
                <MessagesSquare size={17} />
                {staff ? t("Reply", "जवाब दें") : t("Chat with team", "टीम से चैट")}
              </button>
              {isProject &&
                !r.locked &&
                !staff &&
                !final(r) &&
                !ids.some((x) => x.kind === "visit" && !final(x)) && (
                  <button
                    className="btn alt"
                    onClick={() => ui.go("visit", r.id)}
                  >
                    {t("Book site visit", "विज़िट बुक करें")}
                  </button>
                )}
            </div>
          </div>
          {(detail.length > 0 || r.address?.line || r.amount > 0) && (
            <section className="card pr-entry">
              <h3>{t("Request details", "अनुरोध का विवरण")}</h3>
              {!!r.address?.line && (
                <p className="pr-address">
                  <MapPin size={17} />
                  {[r.address.line, r.address.city, r.address.pin]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
              <dl className="pr-details">
                {staff && r.clientEmail && (
                  <div>
                    <dt>{t("Client email", "क्लाइंट का ईमेल")}</dt>
                    <dd>{r.clientEmail}</dd>
                  </div>
                )}
                {staff && r.taxId && (
                  <div>
                    <dt>GSTIN</dt>
                    <dd>{r.taxId}</dd>
                  </div>
                )}
                {detail.map(([key, value]) => (
                  <div key={key}>
                    <dt>{nsText(fname(key, t))}</dt>
                    <dd>
                      {[
                        "3D fee",
                        "Starting fee",
                        "Rate per worker per day",
                        "Estimated total",
                      ].includes(key) && /^\d+$/.test(value)
                        ? money(Number(value))
                        : key === "NS code" || key === "Product"
                          ? nsText(value)
                          : value}
                    </dd>
                  </div>
                ))}
                {r.amount > 0 && !r.shopOrder && (
                  <div>
                    <dt>
                      {isVisit
                        ? t("Visit fee incl. GST", "विज़िट फ़ीस GST सहित")
                        : t("Amount", "राशि")}
                    </dt>
                    <dd>{money(r.amount)}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
          {(isVisit || isProject) && (
            <p className="pr-hint">
              {isVisit &&
                t(
                  `Site visit ${money(visitFee(r))} including GST. `,
                  `साइट विज़िट ${money(visitFee(r))} GST सहित। `,
                )}
              {t(
                `The paid visit fee goes toward the next payment after agreement. 3D design costs ${money(designFee(r))} and includes three approval rounds.`,
                `एग्रीमेंट के बाद चुकाई गई विज़िट फ़ीस अगले भुगतान में समायोजित होगी। ${money(designFee(r))} की 3D डिज़ाइन फ़ीस में मंज़ूरी के तीन राउंड शामिल हैं।`,
              )}
            </p>
          )}
          {!!ids.length && (
            <>
              <h3>{t("Linked records", "जुड़े हुए रिकॉर्ड")}</h3>
              <div className="pr-rows">
                {ids.map((a) => (
                  <Row key={a.id} r={a} ui={ui} staff={staff} />
                ))}
              </div>
            </>
          )}
          {isProject && !staff && !r.locked && (
            <button className="pr-link" onClick={onLock} disabled={ui.busy}>
              <LockKeyhole size={16} />
              {t("Lock this project", "प्रोजेक्ट लॉक करें")}
            </button>
          )}
        </>
      )}
      {section === "chat" ? (
        <>
          <div className="pr-thread" ref={thread} role="log" aria-live="polite">
            {!chat.length && (
              <p className="pr-hint">
                {staff
                  ? t(
                      "Send your first message to the client.",
                      "क्लाइंट को पहला मैसेज भेजें।",
                    )
                  : t(
                      "Send a message to Nirmaan Sena about this request.",
                      "इस अनुरोध के बारे में निर्माण सेना से बात करें।",
                    )}
              </p>
            )}
            {chat.map((e) => (
              <div
                className={
                  "pr-bubble" + (!!e.staff === staff ? " pr-mine" : "")
                }
                key={e.id}
              >
                <strong>
                  {e.staff
                    ? t("Nirmaan Sena", "निर्माण सेना")
                    : staff
                      ? r.clientName || t("Client", "क्लाइंट")
                      : t("You", "आप")}
                </strong>
                {e.body && (!e.file || e.body !== e.filename) && (
                  <p className="pr-body">{e.body}</p>
                )}
                <Att e={e} t={t} />
                <small>{stamp(e.at, t)}</small>
              </div>
            ))}
          </div>
          {!r.locked && <Composer chat ui={ui} staff={staff} r={r} />}
        </>
      ) : (
        section !== "info" && (
          <>
            {section === "pay" && (
              <>
                {r.shopOrder ? (
                  <OrderBill ui={ui} r={r} staff={staff} />
                ) : (
                  <Balances rows={[r]} t={t} />
                )}
                {r.invoice ? (
                  <GstInvoice invoice={r.invoice} t={t} />
                ) : (
                  r.taxOrder &&
                  r.due > 0 && (
                    <p className="pr-hint">
                      {t(
                        "Your GST invoice will appear here after the full payment is verified.",
                        "पूरा भुगतान सत्यापित होने के बाद आपका GST बिल यहाँ दिखेगा।",
                      )}
                    </p>
                  )
                )}
                {staff && ui.openGateways && canPay && (
                  <button className="btn alt" onClick={ui.openGateways}>
                    {t("Manage payment links", "पेमेंट लिंक मैनेज करें")}
                  </button>
                )}
                {staff && r.shopOrder && canPay && (
                  <button className="btn" onClick={() => tab("info")}>
                    {t(
                      "Open details to record a payment",
                      "भुगतान दर्ज करने के लिए विवरण खोलें",
                    )}
                  </button>
                )}
                {!staff && canPay && !!r.checkout?.length && (
                  <section className="card pr-checkout">
                    <h3>
                      <Wallet size={20} />
                      {t("Pay online", "ऑनलाइन भुगतान करें")}
                    </h3>
                    <small>
                      {t(
                        "Check that the merchant is Nirmaan Sena and the amount matches your bill. If the page asks for an amount, enter only the balance shown here.",
                        "मर्चेंट का नाम निर्माण सेना और रकम अपने बिल से मिलाएँ। रकम पूछी जाए तो यहाँ दिख रहा बकाया ही भरें।",
                      )}
                    </small>
                    {r.checkout.map((method, i) => (
                      <a
                        className={"btn " + (i ? "alt" : "gold")}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        key={method.provider}
                        href={method.href}
                      >
                        <span>
                          {r.shopOrder
                            ? t(
                                `Pay with ${providerNames[method.provider]}`,
                                `${providerNames[method.provider]} से भुगतान करें`,
                              )
                            : providerNames[method.provider]}
                        </span>
                        <b>{money(r.due)}</b>
                      </a>
                    ))}
                    <small>
                      {t(
                        "If money was debited, do not pay a second time. Send the transaction reference in chat. Your balance changes after verification.",
                        "रकम कट गई है तो दोबारा भुगतान न करें। चैट में ट्रांज़ैक्शन रेफ़रेंस भेजें। पुष्टि के बाद बकाया बदलेगा।",
                      )}
                    </small>
                  </section>
                )}
                {awaitingFreight(r) && !staff && (
                  <button className="btn alt" onClick={() => tab("chat")}>
                    <MessagesSquare size={18} />
                    {t("Chat about transport", "ट्रांसपोर्ट के बारे में चैट करें")}
                  </button>
                )}
                {canPay && !staff && (
                  <>
                    {!r.checkout?.length &&
                      (r.shopOrder ? (
                        <RequestPaymentLink ui={ui} r={r} />
                      ) : (
                        <p className="pr-hint">
                          {t(
                            "Pay only Nirmaan Sena. Ask for official payment details in this chat. Send the reference after payment. Your balance updates when the team verifies receipt.",
                            "भुगतान केवल निर्माण सेना को करें। आधिकारिक भुगतान विवरण चैट में माँगें और भुगतान का रेफ़रेंस भेजें। टीम की पुष्टि पर बकाया बदलेगा।",
                          )}
                        </p>
                      ))}
                    <button
                      className={r.shopOrder ? "btn alt" : "btn"}
                      onClick={() => tab("chat")}
                    >
                      {t("Open payment chat", "भुगतान के लिए चैट")}
                    </button>
                  </>
                )}
              </>
            )}
            {list.map((e) => (
              <Entry key={e.id} e={e} ui={ui} staff={staff} r={r} />
            ))}
            {!list.length && !(section === "pay" && r.shopOrder) && (
              <div className="card pr-empty">
                <FileText />
                <p>
                  {section === "pay"
                    ? t("No additional transactions.", "अतिरिक्त लेन-देन नहीं हैं।")
                    : section === "docs"
                      ? t(
                          "Drawings, reports and files shared here will appear together.",
                          "शेयर की गई ड्रॉइंग, रिपोर्ट और फ़ाइलें यहाँ दिखेंगी।",
                        )
                      : section === "approve"
                        ? t(
                            "No approval requests yet.",
                            "अभी कोई मंज़ूरी नहीं माँगी गई है।",
                          )
                        : t("No updates yet.", "अभी कोई अपडेट नहीं है।")}
                </p>
              </div>
            )}
          </>
        )
      )}
    </>
  );
}

export default function Projects({ ui }: { ui: any }) {
  const staff = ["admin", "manage"].includes(ui.page);
  const rows: NSRecord[] = staff
    ? ui.user?.admin
      ? ui.all || []
      : []
    : ui.records || [];
  const single = ["record", "manage"].includes(ui.page);
  const r = single ? rows.find((a) => a.id === ui.id) : null;
  return (
    <div className="ns-projects">
      {single ? (
        r ? (
          <RecordView
            key={ui.page + r.id}
            r={r}
            ui={ui}
            rows={rows}
            staff={staff}
          />
        ) : (
          <p>{ui.t("Record unavailable.", "रिकॉर्ड उपलब्ध नहीं है।")}</p>
        )
      ) : (
        <Directory ui={ui} rows={rows} staff={staff} key={ui.page} />
      )}
    </div>
  );
}
