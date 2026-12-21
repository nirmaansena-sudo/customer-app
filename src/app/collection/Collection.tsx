"use client";
import LaminateRates from "../LaminateRates";
import { laminateOptions } from "../nsCode";
import { nsCode } from "../nsCode";
import { useState, useEffect, useRef, useMemo, useDeferredValue } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImageOff,
  LayoutGrid,
  Minus,
  Plus,
  SlidersHorizontal,
  Trash2,
  Truck,
  X,
  PackageOpen,
  ShoppingBag,
  ArrowUpDown,
  RotateCw,
} from "lucide-react";
import {
  type Change,
  type Entry,
  type Row,
  merge,
  source,
  terms,
  photoBlob,
} from "./data";
import { photoMatches } from "./visual";
import { deliveryTime } from "../checkout";
import HomeSearch from "../HomeSearch";
import "./collection.css";

type T = (en: string, hi: string) => string;
type Props = {
  t: T;
  items?: Change[];
  onReview?: (x: Entry) => void;
  ui?: any;
  quick?: string;
  photoURL?: string;
  spot?: { x: number; y: number } | null;
};
const fmt = (n: number) => n.toLocaleString("en-IN");
const money = (n: number) =>
  "₹" +
  n.toLocaleString("en-IN", {
    minimumFractionDigits: n % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const facets: [string, string, string, number][] = [
  ["Home Furniture", "Furniture", "फर्नीचर", 0],
  ["Mandir & Pooja Products", "Mandirs", "मंदिर", 1],
  ["Lighting & Decorative Lights", "Lighting", "लाइटिंग", 3],
  ["Home Décor, Art & Handicrafts", "Décor", "सजावट", 4],
  ["Wardrobes & Storage Solutions", "Storage", "स्टोरेज", 9],
  ["Hardware", "Hardware", "हार्डवेयर", 10],
  ["Home Furnishing & Upholstery", "Furnishings", "फर्निशिंग", 12],
  ["Crockery, Cutlery & Tableware", "Tableware", "टेबलवेयर", 13],
  ["Outdoor Furniture, Garden & Landscaping", "Garden", "गार्डन", 11],
  ["Office & Commercial Furniture", "Office", "ऑफिस", 20],
];
function inGroup(x: Row, group: string) {
  return group === "Hardware"
    ? /hardware|fasteners/i.test(x.category)
    : x.category === group;
}
const ranges = [
  ["", "All prices", "सभी दाम"],
  ["priced", "With prices", "दाम उपलब्ध"],
  ["quote", "On request", "कीमत पूछें"],
  ["under", "Under ₹1,000", "₹1,000 से कम"],
  ["mid", "₹1,000 – ₹10,000", "₹1,000 – ₹10,000"],
  ["over", "Above ₹10,000", "₹10,000 से ऊपर"],
  ["sold", "Sold out", "स्टॉक ख़त्म"],
];
const empty: Change[] = [];
const byName = (s: string) => s.trim().toUpperCase();
export function Photo({
  x,
  t,
  large = false,
}: {
  x: Pick<Row, "photo" | "image" | "name" | "design">;
  t: T;
  large?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const key = x.image || x.photo;
  useEffect(() => {
    let active = true,
      local = "";
    fail(false);
    setUrl("");
    if (x.image || key === null) return;
    const start = () => {
      photoBlob(Number(key))
        .then((blob) => {
          if (active) {
            local = URL.createObjectURL(blob);
            setUrl(local);
          }
        })
        .catch(() => {
          if (active) fail(true);
        });
    };
    let io: IntersectionObserver | undefined;
    if (!large && typeof IntersectionObserver !== "undefined" && ref.current) {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((p) => p.isIntersecting)) {
            io?.disconnect();
            start();
          }
        },
        { rootMargin: "320px" },
      );
      io.observe(ref.current);
    } else start();
    return () => {
      active = false;
      io?.disconnect();
      if (local) URL.revokeObjectURL(local);
    };
  }, [key, large, x.image]);
  return (
    <span className={"nc-pic" + (x.design ? " design" : "")} ref={ref}>
      {failed || key === null ? (
        <span className="nc-missing">
          <ImageOff size={21} />
          {t("Photo unavailable", "फ़ोटो उपलब्ध नहीं")}
        </span>
      ) : x.image || url ? (
        <img
          alt={large ? x.name : ""}
          src={x.image || url}
          loading={large ? "eager" : "lazy"}
          onError={() => fail(true)}
        />
      ) : null}
    </span>
  );
}
function Price({ x, t }: { x: Row; t: T }) {
  const rate = x.price,
    discounted = !!(rate && x.mrp && x.mrp > rate);
  return (
    <span className="nc-cost">
      {rate ? (
        <>
          <strong>{money(rate)}</strong>
          {needsQuote(x) && <small>{/^(NS-VRG-|NS-SAI-)/.test(x.sku) ? "MRP · 0%" : t("Estimate", "अनुमानित")}</small>}
          {discounted && <del>{money(x.mrp!)}</del>}
        </>
      ) : (
        laminateOptions(x.sku) && !x.id ? <><strong>{laminateOptions(x.sku)}</strong><small>{t("Confirm series","सीरीज़ जाँचें")}</small></> : <strong className="nc-ask">{t("Price on request", "कीमत पूछें")}</strong>
      )}
    </span>
  );
}
function DeliveryEstimate({ x, t }: { x: Row; t: T }) {
  if (x.stock === "sold") return null;
  const estimate = deliveryTime(x.category, t);
  if (!estimate) return null;
  const label = t("Estimated delivery", "अनुमानित डिलीवरी");
  return (
    <span className="nc-eta" title={label + " · " + estimate}>
      <Truck size={16} aria-hidden="true" />
      <span>
        <span className="nc-eta-label">{label} · </span>
        {estimate}
      </span>
    </span>
  );
}
function Off({ x }: { x: Row }) {
  const v =
    x.price && x.mrp && x.mrp > x.price
      ? !x.status && /^NS-(HT|PX)-/.test(x.sku)
        ? 30
        : Math.round(((x.mrp - x.price) * 10000) / x.mrp) / 100
      : 0;
  return v > 0 ? <span className="nc-off">−{v}%</span> : null;
}

function needsQuote(x: Row) {
  return !x.id && (x.design || !x.mrp || x.sku === "NS-J22-8D8023FC" || x.sku === "NS-J12-F72E2DA5");
}
function hasRate(x: Row) {
  return !needsQuote(x) && x.price !== null && Number.isFinite(x.price) && x.price > 0;
}

function CartAction({
  x,
  t,
  ui,
  quote,
  close,
}: {
  x: Row;
  t: T;
  ui: {
    cart: Record<string, number>;
    qty: (id: string, n: number) => void;
    go: (page: "cart") => void;
    busy?: boolean;
    guest?: boolean;
  };
  quote: () => void;
  close?: () => void;
}) {
  if (x.stock === "sold") return null;
  const tag = " · " + nsCode(x.sku);
  if (!hasRate(x)) {
    const label = t("Request a quote", "कोटेशन माँगें");
    return ui.guest ? (
      <a
        className="nc-buy quote"
        href={"/#shop/" + encodeURIComponent(nsCode(x.sku))}
        aria-label={
          t("Sign in to request a quote", "कोटेशन माँगने के लिए साइन इन करें") + tag
        }
      >
        {label}
      </a>
    ) : (
      <button
        className="nc-buy quote"
        aria-label={label + tag}
        disabled={ui.busy}
        onClick={quote}
      >
        {label}
      </button>
    );
  }
  const id = x.id || x.sku;
  const qty = Number(ui.cart?.[id]) || 0;
  if (!qty) {
    const add = t("Add to cart", "कार्ट में डालें");
    return (
      <button
        className="nc-buy"
        aria-label={add + tag}
        disabled={ui.busy}
        onClick={() => ui.qty(id, 1)}
      >
        <ShoppingBag size={17} />
        {add}
      </button>
    );
  }
  return (
    <>
      <div
        className="nc-stepper"
        role="group"
        aria-label={t("Quantity", "मात्रा") + tag}
      >
        <button
          disabled={ui.busy}
          aria-label={
            (qty === 1
              ? t("Remove from cart", "कार्ट से हटाएँ")
              : t("Decrease", "घटाएँ")) + tag
          }
          onClick={() => ui.qty(id, qty - 1)}
        >
          {qty === 1 ? <Trash2 size={17} /> : <Minus size={18} />}
        </button>
        <output>{fmt(qty)}</output>
        <button
          disabled={ui.busy || qty >= 999}
          aria-label={t("Increase", "बढ़ाएँ") + tag}
          onClick={() => ui.qty(id, qty + 1)}
        >
          <Plus size={18} />
        </button>
      </div>
      {close && (
        <button
          className="nc-main"
          disabled={ui.busy}
          onClick={() => {
            close();
            ui.go("cart");
          }}
        >
          <ShoppingBag size={18} />
          {t("View cart", "कार्ट देखें")}
        </button>
      )}
    </>
  );
}

function Detail({
  x,
  t,
  ui,
  onReview,
  close,
  toggle,
  saved,
  initialQuote,
}: Props & {
  x: Row;
  close: () => void;
  toggle: () => void;
  saved: boolean;
  initialQuote: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, open] = useState(initialQuote);
  const [copied, copy] = useState(false);
  const [manual, setManual] = useState("");
  const [problem, report] = useState(false);
  const live = !!(x.status === "live" && x.id);
  const sold = x.stock === "sold";
  const showQuote =
    form && !sold && !hasRate(x) && ui && !ui.guest && !onReview;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function share() {
    const link =
      location.origin + "/shop?sku=" + encodeURIComponent(nsCode(x.sku));
    try {
      await navigator.clipboard.writeText(link);
      copy(true);
    } catch {
      setManual(link);
    }
  }
  return (
    <dialog
      className="nc-dialog"
      ref={ref}
      aria-label={x.name}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="nc-inside">
        <button
          className="nc-x"
          onClick={close}
          aria-label={t("Close", "बंद करें")}
        >
          <X size={21} />
        </button>
        <div className="nc-hero">
          <Photo x={x} t={t} large />
        </div>
        <div className="nc-info">
          <div className="nc-ref">{nsCode(x.sku)}</div>
          <h2>{x.name}</h2>
          <p>
            {x.category}
            {x.sub ? " · " + x.sub : ""}
          </p>
          <div className="nc-dprice">
            <Price x={x} t={t} />
            <Off x={x} />
          </div>
          {!onReview && <DeliveryEstimate x={x} t={t} />}
          {x.unit && (
            <p>
              {t("Unit", "यूनिट")} · {x.unit}
            </p>
          )}
          {x.description && x.description !== x.name && <p>{x.description}</p>}
          {sold ? (
            <b className="nc-warn">{t("Sold out", "स्टॉक ख़त्म")}</b>
          ) : (
            !live &&
            !hasRate(x) && (
              <p className="nc-notice">
                {x.design && (onReview || !hasRate(x))
                  ? t(
                      "Confirm the design code, finish and availability before ordering.",
                      "ऑर्डर से पहले डिज़ाइन कोड, फिनिश और उपलब्धता की पुष्टि करें।",
                    )
                  : t(
                      "The team will confirm the price, availability and delivery for your location.",
                      "टीम आपके पते के लिए कीमत, उपलब्धता और डिलीवरी की पुष्टि करेगी।",
                    )}
              </p>
            )
          )}
          {x.design && !live && x.mrp && onReview && (
            <p>
              {t("Previous MRP", "पुरानी MRP")} · {money(x.mrp)}
            </p>
          )}
          <div className="nc-links">
            <button onClick={toggle}>
              <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
              {saved ? t("Saved", "सेव किया") : t("Save", "सेव करें")}
            </button>
            <button onClick={share}>
              {copied ? <Check size={17} /> : <Copy size={17} />}
              {copied ? t("Copied", "कॉपी हुआ") : t("Copy link", "लिंक कॉपी करें")}
            </button>
          </div>
          {manual && (
            <input
              readOnly
              value={manual}
              aria-label={t("Product link", "प्रोडक्ट लिंक")}
              onFocus={(e) => e.target.select()}
            />
          )}
          {onReview ? (
            <button
              className="nc-main"
              onClick={() => {
                ref.current?.close();
                close();
                onReview(x);
              }}
            >
              {t("Review listing", "लिस्टिंग जाँचें")}
            </button>
          ) : !ui ? (
            <a
              className="nc-main"
              href={"/#shop/" + encodeURIComponent(nsCode(x.sku))}
            >
              {t("Open in client app", "क्लाइंट ऐप में खोलें")}
            </a>
          ) : !showQuote ? (
            <div className="nc-buy-row">
              <CartAction
                x={x}
                t={t}
                ui={ui}
                quote={() => open(true)}
                close={close}
              />
            </div>
          ) : null}
          {showQuote && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                report(false);
                const ok = await ui.create({
                  kind: "help",
                  title: ("Quote · " + nsCode(x.sku) + " · " + x.name).slice(
                    0,
                    175,
                  ),
                  details: {
                    "NS code": nsCode(x.sku),
                    Product: x.name,
                    Quantity: String(fields.get("qty")),
                    notes: String(
                      fields.get("note") ||
                        "Please confirm price and availability.",
                    ),
                  },
                });
                if (!ok) report(true);
              }}
            >
              <label>
                {t("Quantity", "मात्रा")}
                <input
                  type="number"
                  name="qty"
                  min="1"
                  max="999"
                  required
                  defaultValue="1"
                />
              </label>
              <label>
                {t(
                  "Size, finish or delivery details (optional)",
                  "साइज़, फ़िनिश या डिलीवरी (वैकल्पिक)",
                )}
                <textarea name="note" rows={2} maxLength={480} />
              </label>
              <button className="nc-main" disabled={ui.busy}>
                {t("Send enquiry", "अनुरोध भेजें")}
              </button>
              {problem && (
                <p role="alert">
                  {t(
                    "Could not send. Please retry.",
                    "भेज नहीं सके। फिर कोशिश करें।",
                  )}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}
export default function Collection({
  t,
  items,
  onReview,
  ui,
  quick,
  photoURL = "",
  spot = null,
}: Props) {
  const compact = quick !== undefined;
  const [all, setAll] = useState<Row[] | null>(null);
  const [delta, change] = useState<Change[]>(empty);
  const [synced, syncedOnce] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, failed] = useState(false);
  const [reload, retry] = useState(0);
  const [q, search] = useState("");
  const needle = useDeferredValue(quick ?? q);
  const [cat, category] = useState("");
  const [sub, subcat] = useState("");
  const [range, price] = useState("");
  const [order, sort] = useState("");
  const [only, restrict] = useState(false);
  const [saved, save] = useState<string[]>([]);
  const [opened, open] = useState("");
  const [quoteSku, requestQuote] = useState("");
  const [page, go] = useState(0);
  const [photo, setPhoto] = useState("");
  const [ranks, rank] = useState<number[] | null>(null);
  const [bad, badPhoto] = useState(false);
  const [showTools, tools] = useState(false);
  const target = useRef<HTMLDivElement>(null);
  const version = useRef("");
  const storeKey = "ns.shortlist.v1." + (ui?.user?.id || "owner");
  const visual = photoURL || photo;
  useEffect(() => {
    let active = true;
    failed(false);
    source()
      .then((rows) => {
        if (active) setAll(rows);
      })
      .catch(() => {
        if (active) failed(true);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  useEffect(() => {
    if (items) return;
    let active = true,
      fetching = false;
    async function pull() {
      if (fetching || (version.current && document.hidden)) return;
      fetching = true;
      try {
        const res = await fetch("/api/catalogue", { cache: "no-store" });
        if (!res.ok) throw Error();
        const next = await res.text();
        if (active && version.current !== next) {
          change(JSON.parse(next));
          version.current = next;
        }
        if (active) {
          setOffline(false);
          syncedOnce(true);
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        fetching = false;
      }
    }
    void pull();
    const id = setInterval(pull, 12000);
    window.addEventListener("focus", pull);
    document.addEventListener("visibilitychange", pull);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("focus", pull);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [!!items, reload]);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storeKey) || "[]");
      if (Array.isArray(data)) save(data);
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    if (!compact && !onReview) {
      const sku =
        ui?.id ||
        (!ui || ui.standalone
          ? new URLSearchParams(location.search).get("sku")
          : null);
      if (sku?.startsWith("q-")) {
        try {
          search(decodeURIComponent(sku.slice(2)));
        } catch {
          search(sku.slice(2));
        }
      } else if (sku) open(byName(sku));
    }
  }, [ui?.id, ui?.standalone, compact, onReview]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  useEffect(() => {
    let active = true;
    rank(null);
    if (visual) {
      badPhoto(false);
      photoMatches(visual, spot)
        .then((x) => {
          if (active) rank(x);
        })
        .catch(() => {
          if (active) badPhoto(true);
        });
    }
    return () => {
      active = false;
    };
  }, [visual, spot]);
  const list = useMemo(
    () => merge(all || [], items ?? delta, !!onReview),
    [all, items, delta, !!onReview],
  );
  const categories = useMemo(
    () => [...new Set(list.map((x) => x.category))].sort(),
    [list],
  );
  const groups = useMemo(
    () =>
      cat
        ? [
            ...new Set(
              list.filter((x) => inGroup(x, cat) && x.sub).map((x) => x.sub),
            ),
          ].sort()
        : [],
    [list, cat],
  );
  const matches = useMemo(() => {
    const tokens = terms(needle);
    // Match pasted codes even with optional spaces or punctuation.
    const exact = byName(needle).replace(/[\s-]+/g, "");
    const byCode = /^NS\d{8}$/.test(exact);
    const seen = new Set<number>();
    const ids = new Map(ranks?.map((id, i) => [id, i]));
    const result = list.filter((x) => {
      if (
        (only && !saved.includes(x.sku)) ||
        (cat && !inGroup(x, cat)) ||
        (sub && sub !== x.sub) ||
        (byCode
          ? nsCode(x.sku) !== exact
          : !tokens.every((w) => x.text.includes(w)))
      )
        return false;
      if (
        (range === "sold" && x.stock !== "sold") ||
        (range === "priced" && !x.price) ||
        (range === "quote" && (hasRate(x) || x.stock === "sold")) ||
        (range === "under" && (!x.price || x.price >= 1000)) ||
        (range === "mid" && (!x.price || x.price < 1000 || x.price > 10000)) ||
        (range === "over" && (!x.price || x.price <= 10000))
      )
        return false;
      if (visual) {
        if (
          x.photo === null ||
          !ids.has(x.photo) ||
          seen.has(x.photo) ||
          x.image
        )
          return false;
        seen.add(x.photo);
      }
      return true;
    });
    if (order)
      result.sort((a, b) =>
        a.price && b.price
          ? (a.price - b.price) * (order === "low" ? 1 : -1)
          : Number(!a.price) - Number(!b.price),
      );
    else if (visual)
      result.sort((a, b) => ids.get(a.photo!)! - ids.get(b.photo!)!);
    return result;
  }, [needle, cat, sub, range, order, only, saved, list, visual, ranks]);
  useEffect(() => go(0), [needle, cat, sub, range, order, only, visual]);
  function toggle(sku: string) {
    const next = saved.includes(sku)
      ? saved.filter((s) => s !== sku)
      : [...saved, sku];
    save(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {}
  }
  function select(v: string) {
    category(v);
    subcat("");
    go(0);
  }
  function clear() {
    search("");
    select("");
    price("");
    sort("");
    restrict(false);
    badPhoto(false);
    setPhoto("");
  }
  function changePage(n: number) {
    go(n);
    target.current?.scrollIntoView({ block: "start" });
  }
  function close() {
    open("");
    requestQuote("");
    if (
      (!ui || ui.standalone) &&
      !onReview &&
      location.search.includes("sku=")
    ) {
      const url = new URL(location.href);
      url.searchParams.delete("sku");
      history.replaceState(history.state, "", url);
    }
  }
  const count = Object.values(ui?.cart || {}).reduce<number>(
    (sum, q) => sum + (Number(q) || 0),
    0,
  );
  const current =
    opened &&
    list.find((x) => byName(x.sku) === opened || nsCode(x.sku) === opened);
  const limit = compact && !visual ? 4 : 24,
    pages = Math.max(1, Math.ceil(matches.length / limit)),
    at = Math.min(pages - 1, page);
  const filters = !!(range || cat || sub || order || only);
  const label = facets.find((f) => f[0] === cat);
  const title = compact
    ? visual
      ? t("Similar products", "मिलते-जुलते प्रोडक्ट")
      : t("Search results", "खोज के नतीजे")
    : only
      ? t("Saved products", "सेव किए प्रोडक्ट")
      : label
        ? t(label[1], label[2])
        : cat ||
          (visual
            ? t("Similar products", "मिलते-जुलते प्रोडक्ट")
            : needle
              ? t("Search results", "खोज के नतीजे")
              : t("All products", "सभी प्रोडक्ट"));
  if (error)
    return (
      <button className="mini" onClick={() => retry(reload + 1)}>
        <RotateCw size={16} />
        {t("Reload products", "प्रोडक्ट फिर से लोड करें")}
      </button>
    );
  if (!items && !synced && offline)
    return (
      <button
        className="mini"
        onClick={() => {
          setOffline(false);
          retry(reload + 1);
        }}
      >
        {t("Retry price check", "रेट दोबारा जाँचें")}
      </button>
    );
  if (!all || (!items && !synced))
    return (
      <div className="nc-load" role="status">
        {t("Loading products…", "प्रोडक्ट लोड हो रहे हैं…")}
      </div>
    );
  if (compact && visual && !ranks)
    return (
      <p className="nc-load" role="status">
        {bad
          ? t(
              "Could not compare this image. Try another photo.",
              "फ़ोटो का मिलान नहीं हुआ। दूसरी फ़ोटो चुनें।",
            )
          : t("Matching photos…", "फ़ोटो का मिलान हो रहा है…")}
      </p>
    );
  if (compact && !matches.length)
    return (
      <p className="nc-load" role="status">
        {visual
          ? t(
              "No matches found. Try another photo.",
              "मिलता-जुलता सामान नहीं मिला। दूसरी फ़ोटो चुनें।",
            )
          : t(
              "No matching products. Try another name or NS code.",
              "कोई प्रोडक्ट नहीं मिला। दूसरा नाम या NS कोड डालें।",
            )}
      </p>
    );
  return (
    <section
      className={
        "nc" +
        (compact ? " compact" : "") +
        (ui && !onReview ? " nc-store" : "")
      }
      aria-label={
        onReview ? t("Product review", "प्रोडक्ट समीक्षा") : t("Shop", "शॉप")
      }
    >
      {!compact && (
        <>
          <div className="nc-head">
            <h1>
              {onReview
                ? t("Product review", "प्रोडक्ट समीक्षा")
                : t("Shop", "शॉप")}
            </h1>
            <div className="nc-find">
              <HomeSearch
                t={t}
                lang={t("en", "hi")}
                query={q}
                change={search}
                clear={clear}
                withPhoto={!!visual}
                photoError={bad}
                onFile={(file) => {
                  if (
                    file.size > 15 * 1024 * 1024 ||
                    !/^image\/(png|jpe?g|webp)$/i.test(file.type)
                  ) {
                    setPhoto("");
                    badPhoto(true);
                    return;
                  }
                  setPhoto(URL.createObjectURL(file));
                  search("");
                  select("");
                  badPhoto(false);
                }}
              />
            </div>
            <button
              className="nc-saved"
              onClick={() => restrict(!only)}
              aria-pressed={only}
            >
              <Bookmark size={18} fill={only ? "currentColor" : "none"} />
              {t("Saved", "सेव किए")} {saved.length || ""}
            </button>
          </div>
          {bad ? (
            <p role="alert">
              {t(
                "Choose a JPG, PNG or WebP photo up to 15 MB.",
                "15 MB तक की JPG, PNG या WebP फ़ोटो चुनें।",
              )}
            </p>
          ) : visual ? (
            <div className="nc-query">
              <img src={visual} alt="" />
              {ranks
                ? t("Matched by colour and texture", "रंग और बनावट से मिलान")
                : t("Matching photos…", "फ़ोटो का मिलान हो रहा है…")}
              <button onClick={clear} aria-label={t("Clear", "हटाएँ")}>
                <X size={18} />
              </button>
            </div>
          ) : null}
          <nav className="nc-cats" aria-label={t("Categories", "कैटेगरी")}>
            <button aria-pressed={!cat} onClick={() => select("")}>
              <i>
                <LayoutGrid size={27} />
              </i>
              {t("All", "सभी")}
            </button>
            {facets.map(([key, en, hi, i]) => {
              const x =
                list.find(
                  (row) => row.sku === all[i]?.sku && inGroup(row, key),
                ) ||
                list.find((row) => inGroup(row, key) && row.photo !== null);
              return (
                x &&
                (key === "Hardware" || categories.includes(key)) && (
                  <button
                    key={key}
                    aria-pressed={cat === key}
                    onClick={() => select(key)}
                  >
                    <i>
                      <Photo x={x} t={t} />
                    </i>
                    {t(en, hi)}
                  </button>
                )
              );
            })}
          </nav>
        </>
      )}
      {!compact && !onReview && !photoURL && <nav aria-label={t("Hardware collections","हार्डवेयर संग्रह")} style={{display:"flex",flexWrap:"wrap",gap:8,margin:"12px 0"}}>
 {[[ "Hettich Hinges","Hettich हिंजेस"],["PHREX Kitchen Accessories","PHREX किचन एक्सेसरीज़"],["Hettich Hinge Parts","Hettich हिंज पार्ट्स"]].map(([label,hi])=>
 <button type="button" key={label} onClick={()=>{clear();search(label)}} style={{border:"1px solid #91aea3",borderRadius:20,background:"#f2f8f5",color:"#214c3d",padding:"9px 13px",fontSize:13,fontWeight:600,cursor:"pointer"}}>{t(label,hi)}</button>)}
 </nav>}
      {!compact && !onReview && !photoURL && <LaminateRates t={t} query={q}/>}
      <div className="nc-bar" ref={target}>
        <h2 aria-live="polite">
          {title} <small>{fmt(matches.length)}</small>
        </h2>
        {!compact && (
          <div className="nc-actions">
            <button
              onClick={() => tools((v) => !v)}
              aria-expanded={showTools}
              className={showTools || filters ? "is-on" : ""}
            >
              <SlidersHorizontal size={16} />
              {t("Filters", "फ़िल्टर")}
              {filters ? " •" : ""}
            </button>
            <label>
              <ArrowUpDown size={16} />
              <select
                aria-label={t("Sort products", "क्रम चुनें")}
                value={order}
                onChange={(e) => sort(e.target.value)}
              >
                <option value="">{t("Sort", "क्रम")}</option>
                <option value="low">{t("Price ↑", "कीमत ↑")}</option>
                <option value="high">{t("Price ↓", "कीमत ↓")}</option>
              </select>
            </label>
          </div>
        )}
      </div>
      {showTools && (
        <div className="nc-options">
          <select
            aria-label={t("Category", "कैटेगरी")}
            value={cat}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">{t("All categories", "सभी कैटेगरी")}</option>
            <option value="Hardware">{t("All hardware", "सभी हार्डवेयर")}</option>
            {categories.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          {!!groups.length && (
            <select
              aria-label={t("Subcategory", "सबकैटेगरी")}
              value={sub}
              onChange={(e) => subcat(e.target.value)}
            >
              <option value="">{t("All types", "सभी प्रकार")}</option>
              {groups.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
          <select
            aria-label={t("Price range", "कीमत की सीमा")}
            value={range}
            onChange={(e) => price(e.target.value)}
          >
            {ranges.map(([v, en, hi]) => (
              <option key={v} value={v}>
                {t(en, hi)}
              </option>
            ))}
          </select>
          <button onClick={clear}>{t("Reset", "रीसेट")}</button>
        </div>
      )}
      {offline && (
        <button className="nc-warn" onClick={() => retry(reload + 1)}>
          {t("Could not refresh prices. Retry", "रेट अपडेट नहीं हुए। फिर कोशिश करें")}
        </button>
      )}
      {!compact && (
        <p className="nc-note">
          {onReview
            ? t(
                "Select an NS code to review its photo and selling price before release.",
                "फ़ोटो और दाम जाँचने के लिए प्रोडक्ट चुनें।",
              )
            : t(
                "Free transport above ₹1,00,000 after discounts.",
                "छूट के बाद ₹1,00,000 से ऊपर ट्रांसपोर्ट मुफ़्त है।",
              )}
        </p>
      )}
      {opened && !current && (
        <button className="nc-warn" onClick={close}>
          {t(
            "This listing is unavailable. Dismiss",
            "यह प्रोडक्ट उपलब्ध नहीं है। बंद करें",
          )}
        </button>
      )}
      <div className="nc-grid">
        {matches.slice(at * limit, (at + 1) * limit).map((x) => {
          const marked = saved.includes(x.sku);
          return (
            <article className="nc-card" key={x.sku}>
              <button className="nc-open" onClick={() => open(x.sku)}>
                <Photo x={x} t={t} />
                <span className="nc-ref">{nsCode(x.sku)}</span>
                <strong className="nc-name">{x.name}</strong>
                <Price x={x} t={t} />
                {!onReview && <DeliveryEstimate x={x} t={t} />}
                {x.stock === "sold" ? (
                  <span className="nc-off sold">
                    {t("Sold out", "स्टॉक ख़त्म")}
                  </span>
                ) : x.status && onReview ? (
                  <span className="nc-off">{x.status}</span>
                ) : (
                  <Off x={x} />
                )}
              </button>
              <button
                className="nc-bookmark"
                aria-label={t("Save ", "सेव करें ") + nsCode(x.sku)}
                aria-pressed={marked}
                onClick={() => toggle(x.sku)}
              >
                <Bookmark size={16} fill={marked ? "currentColor" : "none"} />
              </button>
              {ui && !onReview && (
                <CartAction
                  x={x}
                  t={t}
                  ui={ui}
                  quote={() => {
                    requestQuote(x.sku);
                    open(x.sku);
                  }}
                />
              )}
            </article>
          );
        })}
      </div>
      {!matches.length && !(visual && !ranks) && (
        <div className="nc-empty">
          <PackageOpen size={30} />
          <b>
            {only && !saved.length
              ? t("No saved products yet", "अभी कोई प्रोडक्ट सेव नहीं है")
              : t("No products found", "प्रोडक्ट नहीं मिले")}
          </b>
          <button onClick={clear}>
            {t("Show all products", "सभी प्रोडक्ट देखें")}
          </button>
        </div>
      )}
      {pages > 1 &&
        (compact && !visual ? (
          <button
            className="nc-more"
            onClick={() => {
              ui.go("shop", "q-" + encodeURIComponent(needle));
            }}
          >
            {t("See all matches", "सभी नतीजे देखें")}
          </button>
        ) : (
          <div className="nc-pages">
            <button
              disabled={!at}
              onClick={() => changePage(at - 1)}
              aria-label={t("Previous page", "पिछला पेज")}
            >
              <ChevronLeft size={20} />
            </button>
            <label>
              {t("Page", "पेज")}{" "}
              <select
                aria-label={t("Page number", "पेज नंबर")}
                value={at}
                onChange={(e) => changePage(Number(e.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>{" "}
              / {fmt(pages)}
            </label>
            <button
              disabled={at + 1 === pages}
              onClick={() => changePage(at + 1)}
              aria-label={t("Next page", "अगला पेज")}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        ))}
      {ui && !onReview && count > 0 && (
        <button
          className={"nc-cart" + (ui.standalone ? " standalone" : "")}
          disabled={ui.busy}
          onClick={() => ui.go("cart")}
        >
          <ShoppingBag size={19} />
          {t("View cart", "कार्ट देखें")}
          <span aria-live="polite">{fmt(count)}</span>
          <ChevronRight size={17} />
        </button>
      )}
      {current && (
        <Detail
          key={current.sku}
          x={current}
          t={t}
          ui={ui}
          initialQuote={quoteSku === current.sku}
          onReview={
            onReview
              ? (x) => onReview(all.find((z) => z.sku === x.sku) ?? x)
              : undefined
          }
          toggle={() => toggle(current.sku)}
          saved={saved.includes(current.sku)}
          close={close}
        />
      )}
    </section>
  );
}
