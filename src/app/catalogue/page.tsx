"use client";
import { useState, useEffect } from "react";
import { Languages, ShoppingBag, UserRound, X } from "lucide-react";
import { nsCode } from "../nsCode";
import Collection from "../collection/Collection";
import { Checkout } from "../Shop";
import { guestCartKey, guestCartLimit, readGuestCart } from "../guestCart";
import "./guest.css";

export default function Catalogue() {
  const [hi, set] = useState(false);
  const [page, setPage] = useState<"shop" | "cart" | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [message, toast] = useState("");
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const lang = hi ? "hi" : "en";

  useEffect(() => {
    try {
      set(localStorage.getItem("ns-lang") === "hi");
    } catch {}
    const sync = () => setCart(readGuestCart());
    function onStorage(e: StorageEvent) {
      if (e.key === guestCartKey || e.key === null) sync();
    }
    function onRestore(e: PageTransitionEvent) {
      if (!e.persisted) return;
      sync();
      void checkSession();
    }
    function route() {
      setPage(location.hash === "#cart" ? "cart" : "shop");
      window.scrollTo(0, 0);
    }
    sync();
    route();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onRestore);
    window.addEventListener("hashchange", route);

    const controller = new AbortController();
    // Only an active client session owns a server cart. The site owner can
    // also browse the catalogue without signing in as a client.
    async function checkSession() {
      try {
        const res = await fetch("/api/client", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { user?: { id?: string } };
        if (!data?.user?.id || controller.signal.aborted) return;
        const sku = new URLSearchParams(location.search).get("sku");
        const target = Object.keys(readGuestCart()).length
          ? "/#cart/import"
          : "/#shop" +
            (sku
              ? "/" +
                encodeURIComponent(sku.startsWith("q-") ? sku : nsCode(sku))
              : "");
        location.replace(target);
      } catch {
        // A failed session check must not discard a saved guest cart.
      }
    }
    void checkSession();
    return () => {
      controller.abort();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onRestore);
      window.removeEventListener("hashchange", route);
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => toast(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);

  function go(name: "cart" | "shop") {
    if (location.hash === "#" + name) window.scrollTo(0, 0);
    else location.hash = name;
  }
  function qty(id: string, n: number) {
    if (!Number.isInteger(n) || n < 0 || n > 999) return;
    const next = readGuestCart();
    if (n && !next[id] && Object.keys(next).length >= guestCartLimit) {
      toast(
        t(
          `Your cart can hold up to ${guestCartLimit} different products.`,
          `कार्ट में अधिकतम ${guestCartLimit} अलग-अलग प्रोडक्ट रख सकते हैं।`,
        ),
      );
      return;
    }
    if (n) next[id] = n;
    else delete next[id];
    try {
      localStorage.setItem(guestCartKey, JSON.stringify(next));
      setCart(next);
    } catch {
      toast(
        t(
          "Could not save your cart. Allow site storage and try again.",
          "कार्ट सेव नहीं हुआ। साइट स्टोरेज चालू करके दोबारा कोशिश करें।",
        ),
      );
    }
  }
  function toggle() {
    set(!hi);
    try {
      localStorage.setItem("ns-lang", hi ? "en" : "hi");
    } catch {}
  }
  const ui = {
    guest: true,
    standalone: true,
    cart,
    qty,
    go,
    t,
    lang,
    page,
    busy: false,
    toast,
  };
  return (
    <div className="nc-shell" lang={lang}>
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
            <button aria-label={t("हिंदी", "English")} onClick={toggle}>
              <Languages size={19} />
              <span>{t("हिंदी", "EN")}</span>
            </button>
            <a
              href={count ? "/#cart/import" : "/#shop"}
              aria-label={t("Sign in", "साइन इन करें")}
            >
              <UserRound size={20} />
              <span>{t("Sign in", "साइन इन")}</span>
            </a>
            <button
              aria-label={t("Cart", "कार्ट") + " (" + count + ")"}
              aria-current={page === "cart" ? "page" : undefined}
              onClick={() => go("cart")}
            >
              <ShoppingBag size={21} />
              {count > 0 && <i>{count > 99 ? "99+" : count}</i>}
            </button>
          </div>
        </div>
      </header>
      <main className={page === "cart" ? "shell cart" : "nc-wrap"}>
        {page === "cart" ? (
          <Checkout ui={ui} />
        ) : page === "shop" ? (
          <Collection t={t} ui={ui} />
        ) : null}
      </main>
      {message && (
        <div role="status" className="ns-toast visible">
          {message}
          <button aria-label={t("Close", "बंद करें")} onClick={() => toast("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
