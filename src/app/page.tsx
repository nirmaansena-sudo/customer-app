"use client";
import { nsText } from "./nsCode";
import { useEffect, useState, useRef } from "react";
import {
  Bell,
  ShoppingBag,
  Languages,
  House,
  FolderKanban,
  Clapperboard,
  Store,
  UserRound,
  CalendarDays,
  ChevronLeft,
  HardHat,
  Package,
  ScanLine,
  Armchair,
  DraftingCompass,
  Calculator,
  Hammer,
  MapPin,
  BadgeCheck,
  Wallet,
  BellRing,
  Bookmark,
  MessageCircle,
  LifeBuoy,
  Plus,
  Check,
  X,
  RefreshCw,
  PhoneCall,
  ClipboardList,
} from "lucide-react";
import Account, { VerificationGate } from "./Account";
import Buddy from "./Buddy";
import Book from "./Book";
import Projects, { statusHi } from "./Projects";
import Shop from "./Shop";
import HomeOffers from "./HomeOffers";
import { readGuestCart, clearGuestCart, guestCartLimit } from "./guestCart";

type Row = Record<string, any>;
const links = [
  ["home", "Home", "होम", House],
  ["projects", "Projects", "प्रोजेक्ट", FolderKanban],
  ["reels", "Reels", "रील्स", Clapperboard],
  ["shop", "Shop", "शॉप", Store],
  ["book", "Book", "बुक", CalendarDays],
  ["account", "Account", "अकाउंट", UserRound],
] as const;
const tools = [
  ["shop", "Shop", "शॉप", ShoppingBag],
  ["labour", "Skilled labour", "कारीगर", HardHat],
  ["visit", "Site visit", "साइट विज़िट", CalendarDays],
  ["projects", "Projects", "प्रोजेक्ट", FolderKanban],
  ["orders", "My orders", "मेरे ऑर्डर", Package],
  ["render", "Render to Bag", "रेंडर टू बैग", ScanLine],
  ["furniture", "Custom furniture", "कस्टम फ़र्नीचर", Armchair],
  ["service", "Services", "सर्विसेज़", DraftingCompass],
  ["estimate", "Cost estimator", "लागत का अनुमान", Calculator],
  ["contractor", "Hire a pro", "ठेकेदार", Hammer],
] as const;
const rupee = (n: number) => "₹" + n.toLocaleString("en-IN");
const pending = (r: Row) =>
  r.status === "Cancelled"
    ? []
    : r.events.filter(
        (e: Row) =>
          ["design", "quote", "agreement", "drawing"].includes(e.type) &&
          !r.events.some((x: Row) => x.ref === e.id),
      );
const showDay = (n: number) =>
  new Date(n).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
const open = (r: Row) =>
  !r.locked && !["Delivered", "Completed", "Cancelled"].includes(r.status);
const ideas = [
  ["pi", "Oak and linen", "ओक और लिनेन", "Bedroom", "बेडरूम"],
  ["c6", "Brass and warm wood", "पीतल और लकड़ी", "Dining", "डाइनिंग"],
  ["Dq", "White with walnut", "सफ़ेद और वॉलनट", "Kitchen", "किचन"],
  ["uu", "A quiet retreat", "सुकून का कोना", "Bedroom", "बेडरूम"],
  ["i6", "Built-in storage", "दीवार में स्टोरेज", "Furniture", "फ़र्नीचर"],
  ["interior", "An open plan", "खुला लेआउट", "Living", "लिविंग"],
  ["su", "A shared table", "साझी मेज़", "Office", "ऑफिस"],
];
const api = "/api/client";
const accountErrors: Record<string, string> = {
  "The rate has changed. Review the new price and submit again.":
    "रेट बदल गया है। नया रेट जाँचें और फिर से भेजें।",
  "Check the product and quantity.": "प्रोडक्ट और मात्रा दोबारा जाँचें।",
  "Invalid or expired code. Check the code or request a new one.":
    "OTP गलत है या उसकी समय सीमा खत्म हो गई है। जाँचें या नया OTP माँगें।",
  "Verification is temporarily unavailable. Try again later.":
    "अभी सत्यापन की सेवा उपलब्ध नहीं है। थोड़ी देर बाद कोशिश करें।",
  "Too many attempts. Please wait a few minutes.":
    "कई बार कोशिश हो चुकी है। कुछ मिनट बाद फिर से कोशिश करें।",
  "Please wait a minute before resending.": "दोबारा OTP भेजने के लिए एक मिनट रुकें।",
  "This contact is not awaiting verification.":
    "सत्यापन की स्थिति बदल गई है। पेज रीफ़्रेश करें।",
  "Read and agree to the current Terms & Conditions.":
    "नियम और शर्तें पढ़कर सहमति दें।",
};
async function send(action: string, p: Row, request: string) {
  const form = new FormData(),
    { file, ...rest } = p;
  form.set("action", action);
  form.set("payload", JSON.stringify(rest));
  form.set("request", request);
  if (file) form.set("file", file);
  const response = await fetch(api, {
    method: "POST",
    headers: { "x-ns-client": "1" },
    body: form,
    cache: "no-store",
  });
  const data: any = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function Home({ ui }: { ui: any }) {
  const { user, t, go, records } = ui;
  const approval = records.filter((r: Row) => !r.locked && pending(r).length);
  const due = records.reduce((n: number, r: Row) => n + r.due, 0);
  const orders = records.filter((r: Row) => r.kind === "order" && open(r));
  const recent = records.filter(open).slice(0, 4);
  const site =
    user.addresses.find((x: Row) => x.permanent) || user.addresses[0];
  return (
    <>
      <div className="welcome">
        <div>
          <span className="where">
            <MapPin size={15} />
            {site?.city} · {site?.label}
          </span>
          <h1>
            {t("Namaste", "नमस्ते")}, {user.name.split(" ")[0]}
          </h1>
        </div>
        <button className="mini" onClick={() => go("new")}>
          <Plus size={17} />
          {t("New project", "नया प्रोजेक्ट")}
        </button>
      </div>
      <Shop ui={ui} />
      <HomeOffers ui={ui} />
      <section className="gridtools">
        {tools.map(([route, en, hi, Icon]) => (
          <button key={route} onClick={() => go(route)}>
            <i>
              <Icon size={26} strokeWidth={1.65} />
            </i>
            {t(en, hi)}
          </button>
        ))}
      </section>
      <div className="summary">
        {[
          [
            BadgeCheck,
            t("Approvals", "मंज़ूरियाँ"),
            approval.reduce((n: number, r: Row) => n + pending(r).length, 0),
            approval.length ? "record" : "projects",
          ],
          [Wallet, t("Amount due", "बकाया"), rupee(due), "money"],
          [Package, t("Track orders", "ऑर्डर ट्रैक करें"), orders.length, "orders"],
        ].map(([Icon, name, v, path]: any) => (
          <button
            key={name}
            onClick={() => go(path, path === "record" ? approval[0].id : "")}
          >
            <Icon size={20} />
            <strong>{v}</strong>
            <span>{name}</span>
          </button>
        ))}
      </div>
      {approval.length > 0 && (
        <>
          <h2 className="h-title">
            {t("Waiting for your approval", "आपकी मंज़ूरी बाकी है")}
          </h2>
          {approval.map((r: Row) => (
            <button
              key={r.id}
              className="notice-row"
              onClick={() => go("record", r.id)}
            >
              <ClipboardList size={23} />
              <span>
                <strong>{nsText(r.title || "")}</strong>
                {pending(r)[0].body}
              </span>
            </button>
          ))}
        </>
      )}
      {recent.length > 0 && (
        <>
          <div className="line-title">
            <h2>{t("Recent activity", "हाल की गतिविधि")}</h2>
            <button onClick={() => go("activity")}>
              {t("See all", "सभी देखें")}
            </button>
          </div>
          {recent.map((r: Row) => (
            <button
              key={r.id}
              className="notice-row"
              onClick={() => go("record", r.id)}
            >
              <FolderKanban />
              <span>
                <strong>{nsText(r.title || "")}</strong>
                {r.id} · {t(r.status, statusHi[r.status] || r.status)}
              </span>
              <small>{showDay(r.created)}</small>
            </button>
          ))}
        </>
      )}
      <div className="home-feature">
        <img src="/ru.webp" alt="" />
        <div>
          <h2>{t("Plan a site visit", "साइट विज़िट बुक करें")}</h2>
          <p>
            {t(
              "Measurements, material selection, budgeting and an itemised quote.",
              "साइट की माप, मटेरियल का चुनाव, बजट और पूरा कोटेशन।",
            )}
          </p>
          <button className="btn gold" onClick={() => go("visit")}>
            {t(
              `Book for ${rupee(ui.rates.visit)} incl. GST`,
              `${rupee(ui.rates.visit)} में बुक करें · GST सहित`,
            )}
          </button>
        </div>
      </div>
      <div className="line-title">
        <h2>{t("Design ideas", "डिज़ाइन आइडिया")}</h2>
        <button onClick={() => go("reels", ideas[0][0])}>
          {t("See all ideas", "सभी आइडिया देखें")}
        </button>
      </div>
      <div className="gallery">
        {ideas.slice(0, 4).map(([id, en, hi]) => (
          <button key={id} onClick={() => go("reels", id)}>
            <img src={"/" + id + ".webp"} alt={t(en, hi)} />
            <span>{t(en, hi)}</span>
          </button>
        ))}
      </div>
    </>
  );
}
function feed(ui: any): string[][] {
  return [
    ...(ui.videos || []).map((v: Row) => [
      v.id,
      v.title,
      v.title,
      v.category,
      v.category,
    ]),
    ...ideas,
  ];
}
function Video({ id, title, t }: { id: string; title: string; t: any }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, mute] = useState(true),
    [paused, hold] = useState(true);
  useEffect(() => {
    const video = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (
          entry.intersectionRatio > 0.6 &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          video.play().catch(() => {});
        } else video.pause();
      },
      { threshold: 0.6 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <video
        playsInline
        ref={ref}
        loop
        muted={muted}
        preload="metadata"
        onPause={() => hold(true)}
        onPlay={() => hold(false)}
        aria-label={title}
        src={"/api/reels?id=" + id}
      />
      <div className="reel-controls">
        <button
          onClick={() => {
            const v = ref.current!;
            if (v.paused) v.play().catch(() => {});
            else v.pause();
          }}
        >
          {paused ? t("Play", "चलाएँ") : t("Pause", "रोकें")}
        </button>
        <button onClick={() => mute(!muted)}>
          {muted ? t("Sound on", "आवाज़ सुनें") : t("Mute", "आवाज़ बंद करें")}
        </button>
      </div>
    </>
  );
}
function Reels({ ui }: { ui: any }) {
  const { saved, t, mutate, go } = ui;
  const [tab, select] = useState<"videos" | "ideas" | "saved">(
    ideas.some(([id]) => id === ui.id) ? "ideas" : "videos",
  );
  const source = feed(ui);
  const bookmarks = source.filter(([id]) => saved.includes(id));
  const list =
    tab === "ideas"
      ? ideas
      : tab === "saved"
        ? bookmarks
        : source.filter(([id]) => id.startsWith("V-"));
  const start = Math.max(
    0,
    list.findIndex(([id]) => id === ui.id),
  );
  return (
    <>
      <nav
        className="reel-tabs"
        aria-label={t("Design inspiration", "डिज़ाइन प्रेरणा")}
      >
        <button
          aria-pressed={tab === "videos"}
          onClick={() => select("videos")}
        >
          {t("Reels", "रील्स")}
        </button>
        <button aria-pressed={tab === "ideas"} onClick={() => select("ideas")}>
          {t("Design ideas", "डिज़ाइन आइडिया")}
        </button>
        <button aria-pressed={tab === "saved"} onClick={() => select("saved")}>
          {t("Saved", "सेव किए")} ({bookmarks.length})
        </button>
      </nav>
      <div className="reelview" key={tab}>
        {[...list.slice(start), ...list.slice(0, start)].map(
          ([key, en, hi, area, harea]) => (
            <article key={key}>
              {key.startsWith("V-") ? (
                <Video id={key} title={en} t={t} />
              ) : (
                <img src={"/" + key + ".webp"} alt={t(en, hi)} />
              )}
              <div className="reel-caption">
                <small>{t(area, harea)}</small>
                <h2>{t(en, hi)}</h2>
                <button className="btn gold" onClick={() => go("inquire", key)}>
                  {t("Request this look", "ऐसा डिज़ाइन चाहिए")}
                </button>
              </div>
              <button
                aria-label={t("Save idea", "सेव करें")}
                aria-pressed={saved.includes(key)}
                onClick={() =>
                  mutate("saved", {
                    saved: saved.includes(key)
                      ? saved.filter((v: string) => v !== key)
                      : [...saved, key],
                  })
                }
              >
                <Bookmark fill={saved.includes(key) ? "#f3ad4b" : "none"} />
              </button>
            </article>
          ),
        )}
        {!list.length && (
          <section className="card reel-empty">
            {tab === "saved" ? (
              <Bookmark size={27} />
            ) : (
              <Clapperboard size={27} />
            )}
            <h2>
              {tab === "saved"
                ? t("No saved designs yet", "अभी कोई डिज़ाइन सेव नहीं किया है")
                : t("No reels yet", "अभी कोई रील नहीं है")}
            </h2>
            <p>
              {tab === "saved"
                ? t(
                    "Use the bookmark on a reel or design idea to save it here.",
                    "रील या डिज़ाइन आइडिया पर बुकमार्क दबाकर उसे यहाँ सेव करें।",
                  )
                : t(
                    "New videos from Nirmaan Sena will appear here.",
                    "निर्माण सेना के नए वीडियो यहाँ दिखेंगे।",
                  )}
            </p>
            <button className="btn gold" onClick={() => select("ideas")}>
              {t("Explore design ideas", "डिज़ाइन आइडिया देखें")}
            </button>
          </section>
        )}
      </div>
    </>
  );
}
function Enquiry({ ui }: { ui: any }) {
  const { go, t, user, create, records } = ui;
  const design =
    ui.page === "inquire" ? feed(ui).find((r) => r[0] === ui.id) : null;
  return (
    <div className="help-view">
      <h1>
        {design
          ? t("Design enquiry", "डिज़ाइन की जानकारी")
          : t("Help & support", "सहायता और सपोर्ट")}
      </h1>
      {design ? (
        design[0].startsWith("V-") ? (
          <video
            className="chosen"
            controls
            playsInline
            src={"/api/reels?id=" + design[0]}
          />
        ) : (
          <img className="chosen" src={"/" + design[0] + ".webp"} alt="" />
        )
      ) : (
        <button className="notice-row" onClick={() => go("activity")}>
          <MessageCircle />
          <span>
            <strong>{t("Message the team", "टीम से बात करें")}</strong>
            {t(
              "Open a project or order and select Chat.",
              "प्रोजेक्ट या ऑर्डर खोलकर चैट चुनें।",
            )}
          </span>
        </button>
      )}
      <form
        className="card support"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (!String(data.notes).trim()) return;
          void create({
            kind: design ? "service" : "help",
            title: design ? t(design[1], design[2]) : data.subject,
            addressId: data.addressId || user.addresses[0].id,
            details: {
              notes: data.notes,
              ...(design ? { design: design[1], reference: design[0] } : {}),
            },
          });
        }}
      >
        {design ? (
          <label className="field">
            {t("Site", "साइट")}
            <select name="addressId">
              {user.addresses.map((a: Row) => (
                <option key={a.id} value={a.id}>
                  {a.line}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            {t("Subject", "विषय")}
            <input name="subject" maxLength={110} required />
          </label>
        )}
        <label className="field">
          {t("How can we help?", "हम आपकी कैसे मदद कर सकते हैं?")}
          <textarea rows={5} maxLength={1500} required name="notes" />
        </label>
        <button className="btn" disabled={ui.busy}>
          {t("Send to Nirmaan Sena", "निर्माण सेना को भेजें")}
        </button>
      </form>
      {!design &&
        records
          .filter((r: Row) => r.kind === "help")
          .map((r: Row) => (
            <button
              className="notice-row"
              key={r.id}
              onClick={() => go("record", r.id)}
            >
              <LifeBuoy />
              <span>
                {nsText(r.title || "")}
                <small>{t(r.status, statusHi[r.status] || r.status)}</small>
              </span>
            </button>
          ))}
    </div>
  );
}
function view(ui: any) {
  const { page, go, t, alerts } = ui;
  if (page === "home") return <Home ui={ui} />;
  if (page === "reels") return <Reels ui={ui} />;
  if (
    ["account", "addresses", "bank", "password", "delete", "auth"].includes(
      page,
    )
  )
    return <Account ui={ui} />;
  if (["activity", "record", "orders", "projects", "money"].includes(page))
    return <Projects ui={ui} />;
  if (["cart", "shop", "render"].includes(page)) return <Shop ui={ui} />;
  if (page === "help" || page === "inquire") return <Enquiry ui={ui} />;
  if (page === "notifications")
    return (
      <section className="help-view">
        <h1>{t("Notifications", "सूचनाएँ")}</h1>
        {alerts.length === 0 && (
          <p>
            {t(
              "Team replies and project updates will appear here.",
              "टीम के जवाब और प्रोजेक्ट अपडेट यहाँ दिखेंगे।",
            )}
          </p>
        )}
        {alerts.map(({ r, e }: any) => (
          <button
            key={e.id}
            className="notice-row"
            onClick={() => go("record", r.id)}
          >
            <BellRing />
            <span>
              <strong>{nsText(r.title || "")}</strong>
              {e.body || e.status}
            </span>
            <small>{showDay(e.at)}</small>
          </button>
        ))}
      </section>
    );
  if (
    [
      "book",
      "visit",
      "labour",
      "contractor",
      "service",
      "furniture",
      "new",
      "estimate",
    ].includes(page)
  )
    return <Book ui={ui} />;
  return <Home ui={ui} />;
}
export default function App() {
  const [data, setData] = useState<any>(null),
    [err, error] = useState(false),
    [lang, language] = useState("en");
  const [path, route] = useState(["home", ""]),
    [busy, setBusy] = useState(false),
    [message, msg] = useState("");
  const moves = useRef(0),
    writing = useRef(false),
    cartStore = useRef<Record<string, number>>({}),
    sequence = useRef(0),
    saving = useRef(0);
  const queued = useRef<Promise<unknown>>(Promise.resolve());
  const attempts = useRef<{ body: string; key: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = (s: string) => {
    msg(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => msg(""), 4800);
  };
  const t = (en: string, hi: string) => (lang === "hi" ? hi : en);
  const user = data?.user,
    page = user ? path[0] : "auth",
    id = path[1];
  function update(next: any) {
    if (!saving.current) cartStore.current = next.cart || {};
    setData({ ...next, cart: cartStore.current });
    error(false);
  }
  async function load(quiet = false) {
    const seq = ++sequence.current;
    try {
      const r = await fetch(api, { cache: "no-store" });
      if (!r.ok) throw Error();
      const next = await r.json();
      if (seq === sequence.current) update(next);
      return true;
    } catch {
      if (!quiet) error(true);
      return false;
    }
  }
  const onRoute = () => {
    const [name, ref] = location.hash.slice(1).split("/");
    route([name || "home", ref || ""]);
    window.scrollTo(0, 0);
  };
  const go = (name: string, ref = "") => {
    const next = "#" + name + (ref ? "/" + ref : "");
    if (location.hash === next) onRoute();
    else {
      moves.current++;
      location.hash = next;
    }
  };
  function changeLanguage(code: string) {
    language(code);
    document.documentElement.lang = code;
    try {
      localStorage.setItem("ns-lang", code);
    } catch {}
  }
  useEffect(() => {
    try {
      changeLanguage(localStorage.getItem("ns-lang") === "hi" ? "hi" : "en");
    } catch {}
    onRoute();
    window.addEventListener("hashchange", onRoute);
    void load();
    if (
      "serviceWorker" in navigator &&
      location.protocol === "https:" &&
      process.env.NODE_ENV === "production"
    )
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => window.removeEventListener("hashchange", onRoute);
  }, []);
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      if (!document.hidden && !writing.current && !saving.current)
        void load(true);
    };
    const i = setInterval(
      refresh,
      ["record", "shop", "cart"].includes(page)
        ? 6500
        : page === "home"
          ? 15000
          : 30000,
    );
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(i);
      window.removeEventListener("focus", refresh);
    };
  }, [user?.id, page]);
  async function mutate(action: string, payload: any) {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    sequence.current++;
    const body = JSON.stringify([
      action,
      payload,
      payload.file?.name,
      payload.file?.size,
      payload.file?.lastModified,
    ]);
    const request =
      attempts.current?.body === body
        ? attempts.current.key
        : crypto.randomUUID();
    attempts.current = { body, key: request };
    try {
      await queued.current;
      const result = await send(action, payload, request);
      attempts.current = null;
      if (["logout", "delete"].includes(action)) update({ user: null });
      const refreshed = await load();
      if (action === "importCart" && result.removed)
        toast(
          t(
            "Unavailable items were removed. Review your cart.",
            "जो सामान अभी उपलब्ध नहीं है उसे हटा दिया गया। कार्ट देखें।",
          ),
        );
      if (["register", "login", "logout", "delete"].includes(action)) {
        if (
          (action === "login" || action === "register") &&
          (location.hash === "#estimate" ||
            /^#(?:shop|cart)(?:\/|$)/.test(location.hash))
        )
          onRoute();
        else go("home");
        if (action === "register")
          toast(t("Your client ID is ready.", "आपकी क्लाइंट आईडी बन गई है।"));
      } else if (action === "create") {
        go("record", result.id);
        toast(t("Saved · ", "सेव हुआ · ") + result.id);
      } else if (action === "password")
        toast(t("Password changed.", "पासवर्ड बदल गया।"));
      if (!refreshed)
        toast(
          t(
            "Saved. Refresh to see your changes.",
            "सेव हो गया। बदलाव देखने के लिए रिफ़्रेश करें।",
          ),
        );
      return true;
    } catch (e: any) {
      if (action === "create" || action === "cart") await load(true);
      if (
        [
          "password",
          "checkOtp",
          "bank",
          "delete",
          "register",
          "login",
          "removeBank",
        ].includes(action)
      )
        attempts.current = null;
      const reason =
        lang === "hi" && Object.hasOwn(accountErrors, e?.message)
          ? accountErrors[e.message]
          : e?.message;
      toast(
        reason && reason.length < 125 && !reason.includes("JSON")
          ? reason
          : t(
              "Could not connect. Please try again.",
              "कनेक्शन नहीं हुआ। दोबारा कोशिश करें।",
            ),
      );
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const [cartSaving, saveCart] = useState(false);
  const [importFailed, failImport] = useState(false);
  const importing = page === "cart" && id === "import";
  const transferring = useRef(false);
  useEffect(() => {
    if (
      !importing ||
      busy ||
      !user ||
      data?.pending ||
      transferring.current ||
      importFailed
    )
      return;
    const bag = readGuestCart();
    const finish = () => {
      if (location.hash === "#cart/import") {
        history.replaceState(null, "", "#cart");
        onRoute();
      }
    };
    if (!Object.keys(bag).length) {
      finish();
      return;
    }
    async function transfer() {
      transferring.current = true;
      try {
        const result = await mutate("importCart", { cart: bag });
        if (!result) {
          failImport(true);
          return;
        }
        clearGuestCart();
        finish();
      } finally {
        transferring.current = false;
      }
    }
    void transfer();
  }, [importing, busy, user?.id, !!data?.pending, importFailed]);
  function qty(item: string, n: number) {
    if (writing.current || transferring.current) return;
    const cart = { ...cartStore.current };
    if (n > 0 && !cart[item] && Object.keys(cart).length >= guestCartLimit) {
      toast(
        t(
          "Your cart can hold up to 100 different products.",
          "कार्ट में अधिकतम 100 अलग-अलग प्रोडक्ट रख सकते हैं।",
        ),
      );
      return;
    }
    sequence.current++;
    saveCart(true);
    if (n > 0) cart[item] = n;
    else delete cart[item];
    cartStore.current = cart;
    setData((d: any) => ({ ...d, cart }));
    saving.current++;
    queued.current = queued.current.then(async () => {
      try {
        await send("cart", { cart }, crypto.randomUUID());
      } catch {
        toast(t("Could not save your bag.", "कार्ट सेव नहीं हुआ।"));
        if (saving.current === 1) {
          saving.current--;
          await load();
          if (!saving.current) saveCart(false);
          return;
        }
      }
      saving.current--;
      if (!saving.current) {
        saveCart(false);
        if (!writing.current) await load(true);
      }
    });
  }
  useEffect(() => {
    if (page === "notifications" && user) void mutate("seen", {});
  }, [page]);
  const active = links.some((x) => x[0] === page)
    ? page
    : ["cart", "render"].includes(page)
      ? "shop"
      : ["record", "new"].includes(page)
        ? "projects"
        : [
              "service",
              "contractor",
              "estimate",
              "labour",
              "furniture",
              "visit",
            ].includes(page)
          ? "book"
          : "account";
  const alerts: any[] = [];
  for (const r of data?.records || [])
    for (const e of r.events) if (e.staff) alerts.push({ r, e });
  alerts.sort((a, b) => b.e.at - a.e.at);
  const ui = {
    ...data,
    user,
    t,
    go,
    page,
    id,
    lang,
    toggleLang: () => changeLanguage(lang === "hi" ? "en" : "hi"),
    busy,
    mutate,
    toast,
    qty,
    importing,
    cartSaving,
    alerts,
    create: (p: any) => mutate("create", p),
    order: (p: any) => mutate("create", { ...p, kind: "order" }),
  };
  const count = Object.values(cartStore.current).reduce((a, b) => a + b, 0);
  const feedback = (
    <div
      role="status"
      aria-live="polite"
      className={"ns-toast" + (message ? " visible" : "")}
    >
      {message}
      <button aria-label="Close" onClick={() => msg("")}>
        <X size={16} />
      </button>
    </div>
  );
  if (!data)
    return (
      <div className="ns-wait">
        <img src="/logo.webp" alt="Nirmaan Sena" width={86} />
        {err ? (
          <button className="btn" onClick={() => void load()}>
            <RefreshCw size={18} />
            {t("Reconnect", "दोबारा जुड़ें")}
          </button>
        ) : (
          <span />
        )}
      </div>
    );
  if (!user)
    return (
      <>
        {view(ui)}
        {feedback}
      </>
    );
  if (data.pending)
    return (
      <>
        <VerificationGate key={data.pending.channel || "terms"} ui={ui} />
        {feedback}
      </>
    );
  return (
    <>
      <header className="ns-header">
        <div>
          <img className="brand" src="/logo.webp" alt="Nirmaan Sena" />
          <div className="slogan">
            {t("Neev Se Nirman Tak", "नींव से निर्माण तक")}
            <small>
              {t("Hamari Sena, Nirmaan Sena", "हमारी सेना, निर्माण सेना")}
            </small>
          </div>
          <div className="actions">
            <button aria-label="Change language" onClick={ui.toggleLang}>
              <Languages size={19} />
              <span>{t("हिंदी", "EN")}</span>
            </button>
            <button
              aria-label={t("Notifications", "सूचनाएँ")}
              onClick={() => go("notifications")}
            >
              <Bell size={21} />
              {alerts.some((a) => a.e.at > user.seen) && <i />}
            </button>
            <button aria-label={t("Cart", "कार्ट")} onClick={() => go("cart")}>
              <ShoppingBag size={21} />
              {count > 0 && <i>{count}</i>}
            </button>
          </div>
        </div>
      </header>
      <main className={"shell " + page} key={page + id}>
        {!links.some((x) => x[0] === page) && (
          <button
            className="back-btn"
            onClick={() => {
              if (moves.current > 0 && history.length > 1) {
                moves.current--;
                history.back();
              } else
                go(
                  page === "notifications"
                    ? "home"
                    : page === "record"
                      ? "activity"
                      : active,
                );
            }}
          >
            <ChevronLeft size={17} />
            {t("Back", "वापस")}
          </button>
        )}
        {err && (
          <button className="notice-row" onClick={() => void load()}>
            {t("Connection lost. Tap to retry.", "फिर से जुड़ने के लिए दबाएँ।")}
          </button>
        )}
        {importing && importFailed ? (
          <section className="card support">
            <h2>
              {t(
                "Your cart is saved on this device.",
                "आपका कार्ट इस डिवाइस पर सेव है।",
              )}
            </h2>
            <button className="btn" onClick={() => failImport(false)}>
              {t("Retry adding to my cart", "फिर से कार्ट में जोड़ें")}
            </button>
            <button
              className="mini"
              onClick={() => {
                go("cart");
                failImport(false);
              }}
            >
              {t("Open account cart", "अकाउंट का कार्ट खोलें")}
            </button>
          </section>
        ) : (
          view(ui)
        )}
      </main>
      <nav className="navdock" aria-label="Main">
        <div>
          {links.map(([key, en, hi, Icon]) => (
            <button
              aria-current={active === key ? "page" : undefined}
              key={key}
              onClick={() => go(key)}
            >
              <Icon strokeWidth={active === key ? 2.3 : 1.75} size={22} />
              <span>{t(en, hi)}</span>
            </button>
          ))}
        </div>
      </nav>
      <Buddy key={user.id} ui={ui} />
      {feedback}
    </>
  );
}
