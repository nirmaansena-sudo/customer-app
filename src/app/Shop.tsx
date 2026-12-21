"use client";
import { nsCode, nsText } from "./nsCode";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Truck,
  ArrowRight,
  ShoppingCart,
  CreditCard,
  ImagePlus,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  MapPin,
} from "lucide-react";
import { type Product } from "./catalog";
import "./shop.css";
import { calculateTax, states, validGstin, type ShopTax } from "./gst";
import Collection, { Photo } from "./collection/Collection";
import { rupees } from "./gateway";
import { checkout, deliveryTime, paise, transportPrice } from "./checkout";
import "./cart.css";
import HomeSearch from "./HomeSearch";
import type { Area } from "./visual";

const limit = 999;

function Price({ item, t }: { item: Product; t: any }) {
  const mrp = item.mrp ?? item.price;
  const percent =
    item.discount ??
    (mrp ? Math.round((1 - item.price / mrp) * 10000) / 100 : 0);
  return (
    <span className="s-price">
      {rupees(item.price)}
      <span> / {t(item.unit, item.unitHi)}</span>
      {mrp > item.price && (
        <span className="s-offer">
          <del>MRP {rupees(mrp)}</del>
          {percent > 0 && (
            <b>
              {percent}% {t("off", "छूट")}
            </b>
          )}
        </span>
      )}
    </span>
  );
}
function Quantity({
  item,
  ui,
  disabled = false,
}: {
  item: Product;
  ui: any;
  disabled?: boolean;
}) {
  const { t } = ui;
  const q = ui.cart[item.id] || 0;
  const name = nsText(t(item.name, item.hi || item.name));
  const [draft, edit] = useState<string | null>(null);
  function send(n: number) {
    edit(null);
    if (n > limit)
      ui.toast(t("The maximum is 999 per item.", "हर सामान की सीमा 999 है।"));
    ui.qty(item.id, Math.min(limit, Math.max(0, n)));
  }
  if (!q)
    return (
      <button
        className="s-add"
        disabled={disabled}
        aria-label={t("Add to cart", "कार्ट में डालें") + " · " + name}
        onClick={() => send(1)}
      >
        <Plus size={17} />
        {t("Add", "जोड़ें")}
      </button>
    );
  return (
    <div className="s-qty">
      <button
        disabled={disabled}
        onClick={() => send(q - 1)}
        aria-label={
          t(q === 1 ? "Remove" : "Decrease", q === 1 ? "हटाएँ" : "घटाएँ") +
          " · " +
          name
        }
      >
        {q === 1 ? <Trash2 size={16} /> : <Minus size={16} />}
      </button>
      <input
        value={draft ?? q}
        aria-label={t("Quantity", "मात्रा") + " · " + name}
        inputMode="numeric"
        disabled={disabled}
        maxLength={3}
        onFocus={(e) => e.target.select()}
        onChange={(e) => edit(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={() =>
          draft !== null && draft !== "" ? send(+draft) : edit(null)
        }
      />
      <button
        disabled={disabled || q >= limit}
        onClick={() => send(q + 1)}
        aria-label={t("Increase", "बढ़ाएँ") + " · " + name}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
type Line = Product & { photo?: number | null };
type Preview = { key: string; cartItems: Line[]; transport: number };
export function Checkout({ ui }: { ui: any }) {
  const { cart, t } = ui;
  const key = Object.keys(cart).sort().join(",");
  const [quote, setQuote] = useState<Preview | null>(null);
  const [failed, fail] = useState("");
  const [retry, again] = useState(0);
  const current: Line[] = ui.cartItems || [];
  const verified =
    !ui.guest &&
    key ===
      current
        .map((x) => x.id)
        .sort()
        .join(",");
  useEffect(() => {
    if (!key || verified || ui.importing) return;
    const ctrl = new AbortController();
    fetch("/api/cart?ids=" + encodeURIComponent(key), {
      cache: "no-store",
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = (await r.json()) as Preview;
        if (!ctrl.signal.aborted) setQuote({ ...data, key });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(key);
      });
    return () => ctrl.abort();
  }, [key, verified, retry, ui.importing]);
  const data = verified
    ? { cartItems: current, transport: transportPrice(current, ui.rates) }
    : quote?.key === key
      ? quote
      : null;
  if (ui.importing || (key && !data))
    return (
      <section className="ns-shop s-empty" role="status">
        <ShoppingBag size={30} />
        {failed === key && key ? (
          <>
            <p>
              {t("Could not check current prices.", "अभी कीमतें नहीं मिल पाईं।")}
            </p>
            <button
              className="btn"
              onClick={() => {
                fail("");
                again((n) => n + 1);
              }}
            >
              {t("Try again", "फिर कोशिश करें")}
            </button>
          </>
        ) : (
          t("Checking your cart…", "कार्ट जाँच रहे हैं…")
        )}
      </section>
    );
  const items = data?.cartItems || [];
  const missing = Object.keys(cart).filter(
    (id) => !items.some((x) => x.id === id),
  );
  const total =
    items.reduce((sum, item) => sum + paise(item.price) * cart[item.id], 0) /
    100;
  return (
    <Cart
      ui={ui}
      items={items}
      total={total}
      rate={data?.transport ?? 0}
      missing={missing}
    />
  );
}
function Cart({
  ui,
  items,
  total,
  rate,
  missing,
}: {
  ui: any;
  items: Line[];
  total: number;
  rate: number;
  missing: string[];
}) {
  const { t, go, cart } = ui;
  const [confirm, advance] = useState(false);
  const price = checkout(total, rate);
  const savings =
    items.reduce(
      (v, x) =>
        v + Math.max(0, paise(x.mrp ?? x.price) - paise(x.price)) * cart[x.id],
      0,
    ) / 100;
  const quantity = items.reduce((v, x) => v + cart[x.id], 0);
  const moveTo = (next: boolean) => {
    advance(next);
    window.scrollTo(0, 0);
  };
  const deliveryLabel = t("Est. delivery", "अनुमानित डिलीवरी");
  const addresses = ui.user?.addresses || [];
  const [selected, select] = useState("");
  const address =
    addresses.find((a: any) => a.id === selected) ||
    addresses.find((a: any) => a.permanent) ||
    addresses[0];
  const [busy, lock] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const tax: ShopTax | null = ui.shopTax;
  const ready =
    tax && items.length && items.every((x) => Object.hasOwn(tax.items, x.id))
      ? tax
      : null;
  const [buyerName, changeName] = useState<string>(ui.user?.name || "");
  const [buyerGST, changeGST] = useState<string>(ui.user?.gst || "");
  const [delivery, changeDelivery] = useState("");
  const state = delivery.startsWith(address?.id + ":")
    ? delivery.slice(address.id.length + 1)
    : "";
  const gstError =
    buyerGST &&
    (!validGstin(buyerGST) || (state && buyerGST.slice(0, 2) !== state));
  const bill =
    ready && state
      ? calculateTax(
          items.map((x) => ({
            name: x.name,
            sku: x.sku,
            price: x.price,
            unit: x.unit,
            qty: cart[x.id],
            ...ready.items[x.id],
          })),
          ready.state,
          state,
        )
      : null;
  const taxMoney = (n: number) =>
    "₹" +
    n.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  async function sendOrder() {
    if (
      sending.current ||
      !address ||
      !items.length ||
      missing.length ||
      ui.guest ||
      ui.busy ||
      ui.cartSaving
    )
      return;
    sending.current = true;
    lock(true);
    setError("");
    try {
      const ok = await ui.order({
        checkout: price,
        items: items.map(({ id, price }) => ({ id, qty: cart[id], price })),
        addressId: address.id,
        ...(ready
          ? {
              billing: {
                name: buyerName.trim(),
                gstin: buyerGST,
                state,
                revision: ready.revision,
              },
            }
          : {}),
      });
      if (ok === false)
        setError(
          t(
            "Order request not confirmed. Check My Orders before retrying.",
            "ऑर्डर की पुष्टि नहीं हुई। दोबारा भेजने से पहले मेरे ऑर्डर देखें।",
          ),
        );
    } catch {
      setError(
        t(
          "Order request not confirmed. Check My Orders before retrying.",
          "ऑर्डर की पुष्टि नहीं हुई। दोबारा भेजने से पहले मेरे ऑर्डर देखें।",
        ),
      );
    } finally {
      sending.current = false;
      lock(false);
    }
  }
  return (
    <section className="ns-shop">
      <div className="s-heading">
        <h1>{confirm ? t("Checkout", "चेकआउट") : t("My cart", "मेरा कार्ट")}</h1>
        <button
          className="s-link"
          disabled={busy}
          onClick={() => (confirm ? moveTo(false) : go("shop"))}
        >
          {confirm
            ? t("Edit cart", "कार्ट बदलें")
            : t("Keep shopping", "और सामान देखें")}
        </button>
      </div>
      {!!items.length && (
        <div className="cc-steps">
          {[
            [ShoppingCart, t("Cart", "कार्ट")],
            [MapPin, t("Delivery", "डिलीवरी")],
            [CreditCard, t("Payment", "भुगतान")],
          ].map(([Icon, label]: any, i) => (
            <span
              key={i}
              className={i <= (confirm ? 1 : 0) ? "on" : ""}
              aria-current={i === (confirm ? 1 : 0) ? "step" : undefined}
            >
              <Icon size={16} />
              {label}
            </span>
          ))}
        </div>
      )}
      {ui.cartChanged && (
        <p role="status" className="cc-error">
          {t(
            "Some products became unavailable and were removed. Please review the cart.",
            "कुछ सामान उपलब्ध नहीं है और कार्ट से हटा दिया गया है। कार्ट फिर से जाँचें।",
          )}
        </p>
      )}
      {missing.map((id) => (
        <div key={id} className="cc-error">
          {nsCode(id)} · {t("No longer available", "अब उपलब्ध नहीं")}{" "}
          <button className="s-link" onClick={() => ui.qty(id, 0)}>
            {t("Remove", "हटाएँ")}
          </button>
        </div>
      ))}
      {!items.length ? (
        <div className="s-empty">
          <ShoppingBag size={38} />
          <h2>{t("Your cart is empty", "आपका कार्ट खाली है")}</h2>
          <p>
            {t(
              "Add materials from the shop or find a finish in a photo.",
              "शॉप से सामान चुनें या फ़ोटो में पसंद आई फ़िनिश खोजें।",
            )}
          </p>
          <button className="btn" onClick={() => go("shop")}>
            {t("Browse materials", "सामान देखें")}
          </button>
        </div>
      ) : (
        <div className="s-checkout">
          <div className="s-cartlist">
            {items.map((item) => {
              const eta = deliveryTime(item.category, t);
              return (
                <div className="s-row cc-line" key={item.id}>
                  <Photo
                    x={{
                      photo: item.photo ?? null,
                      image: item.image,
                      name: item.name,
                      design: false,
                    }}
                    t={t}
                  />
                  <div>
                    <div className="cc-product">
                      <strong>
                        {nsText(t(item.name, item.hi || item.name))}
                      </strong>
                      {!confirm && (
                        <button
                          disabled={busy}
                          onClick={() => ui.qty(item.id, 0)}
                          aria-label={
                            t("Remove product", "सामान हटाएँ") +
                            " · " +
                            nsText(item.name)
                          }
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </div>
                    <small className="cc-sku">{nsCode(item.sku)}</small>
                    <Price item={item} t={t} />
                    <div className="cc-eta">
                      <Truck size={15} />
                      {eta
                        ? deliveryLabel + " · " + eta
                        : t(
                            "Delivery date on confirmation",
                            "डिलीवरी की तारीख़ पुष्टि पर मिलेगी",
                          )}
                    </div>
                    <div className="s-flex">
                      {confirm ? (
                        <span>
                          {t("Qty", "मात्रा")} × {cart[item.id]}
                        </span>
                      ) : (
                        <Quantity item={item} ui={ui} disabled={busy} />
                      )}
                      <b>{rupees((paise(item.price) * cart[item.id]) / 100)}</b>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="s-summary">
            {confirm && (
              <>
                <h2>
                  <MapPin size={19} />
                  {t("Delivery address", "डिलीवरी पता")}
                </h2>
                {addresses.map((a: any) => (
                  <label key={a.id} className="s-addr">
                    <input
                      name="delivery"
                      type="radio"
                      checked={a.id === address?.id}
                      disabled={busy}
                      onChange={() => select(a.id)}
                    />
                    <span>
                      <strong>{a.label}</strong>
                      {[a.line, a.city, a.pin].filter(Boolean).join(", ")}
                    </span>
                  </label>
                ))}
                <button className="s-link" onClick={() => go("addresses")}>
                  {t(
                    address ? "Manage addresses" : "Add address",
                    address ? "पते बदलें" : "पता जोड़ें",
                  )}
                </button>
                {ready && address && (
                  <div className="s-tax">
                    <h2>{t("GST billing", "GST बिल")}</h2>
                    <small>
                      {t(
                        "Your delivery address is also your billing address.",
                        "डिलीवरी का पता ही बिल का पता रहेगा।",
                      )}
                    </small>
                    <label className="field">
                      {t("Delivery state", "डिलीवरी का राज्य")}
                      <select
                        value={state}
                        onChange={(e) =>
                          changeDelivery(address.id + ":" + e.target.value)
                        }
                        disabled={busy}
                      >
                        <option value="">
                          {t("Select a state", "राज्य चुनें")}
                        </option>
                        {Object.entries(states)
                          .sort((a, b) => a[1].localeCompare(b[1]))
                          .map(([code, name]) => (
                            <option value={code} key={code}>
                              {name} ({code})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="field">
                      {t("Billing name", "बिल पर नाम")}
                      <input
                        value={buyerName}
                        maxLength={120}
                        onChange={(e) => changeName(e.target.value)}
                        disabled={busy}
                      />
                    </label>
                    <label className="field">
                      {t("Buyer GSTIN (optional)", "खरीदार का GSTIN (वैकल्पिक)")}
                      <input
                        maxLength={15}
                        value={buyerGST}
                        onChange={(e) =>
                          changeGST(e.target.value.trim().toUpperCase())
                        }
                        disabled={busy}
                      />
                    </label>
                    {gstError && (
                      <small className="s-error">
                        {t(
                          "Check your GSTIN and delivery state.",
                          "GSTIN और डिलीवरी का राज्य जाँचें।",
                        )}
                      </small>
                    )}
                    {bill && (
                      <div aria-live="polite">
                        <div className="s-flex">
                          <span>{t("Taxable amount", "कर योग्य राशि")}</span>
                          {taxMoney(bill.taxable)}
                        </div>
                        {bill.interstate ? (
                          <div className="s-flex">
                            <span>IGST</span>
                            {taxMoney(bill.igst)}
                          </div>
                        ) : (
                          <>
                            <div className="s-flex">
                              <span>CGST</span>
                              {taxMoney(bill.cgst)}
                            </div>
                            <div className="s-flex">
                              <span>{bill.ut ? "UTGST" : "SGST"}</span>
                              {taxMoney(bill.sgst)}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <hr className="cc-divider" />
              </>
            )}
            <h2>{t("Order summary", "ऑर्डर का विवरण")}</h2>
            <div className="cc-costs" aria-live="polite">
              {savings > 0 && (
                <>
                  <div>
                    <span>{t("Before discounts", "छूट से पहले")}</span>
                    <span>{rupees((paise(total) + paise(savings)) / 100)}</span>
                  </div>
                  <div className="cc-green">
                    <span>{t("You save", "आपकी बचत")}</span>
                    <span>− {rupees(savings)}</span>
                  </div>
                </>
              )}
              <div>
                <span>
                  {t("Items", "सामान")} ({quantity})
                  {ready ? t(" incl. GST", " GST सहित") : ""}
                </span>
                <span>{rupees(total)}</span>
              </div>
              <div>
                <span>{t("Transport", "ट्रांसपोर्ट")}</span>
                <b className={price.freight === 0 ? "cc-green" : ""}>
                  {price.freight === 0
                    ? t("Free", "मुफ़्त")
                    : price.freight === null
                      ? t("Quote required", "दर की पुष्टि बाकी")
                      : "+ " + rupees(price.freight)}
                </b>
              </div>
            </div>
            <div
              className={
                "cc-shipping" + (price.freight === 0 ? " achieved" : "")
              }
            >
              <Truck size={19} />
              <div>
                {price.freight === 0
                  ? t(
                      "Your order qualifies for free transport.",
                      "इस ऑर्डर का ट्रांसपोर्ट मुफ़्त है।",
                    )
                  : t(
                      "Free transport on orders above ₹1,00,000 after discounts.",
                      "छूट के बाद ₹1,00,000 से ऊपर के ऑर्डर पर ट्रांसपोर्ट मुफ़्त है।",
                    )}
                {price.freight !== 0 && items.length > 1 && (
                  <small>
                    {t(
                      "Only the highest applicable charge applies once.",
                      "सिर्फ़ सबसे बड़ा लागू चार्ज एक बार लगेगा।",
                    )}
                  </small>
                )}
              </div>
            </div>
            <div className="s-flex s-total">
              <span>
                {price.total === null
                  ? t("Items subtotal", "सामान का कुल")
                  : t("Order total", "ऑर्डर का कुल")}
              </span>
              <b>{rupees(price.total ?? total)}</b>
            </div>
            {price.total === null && (
              <p className="s-fine">
                {t(
                  "We’ll confirm transport in your order. Review the final total before paying.",
                  "टीम ऑर्डर में ट्रांसपोर्ट जोड़ेगी। भुगतान से पहले पूरी राशि देखें।",
                )}
              </p>
            )}
            {confirm && (
              <p className="s-fine">
                {ready
                  ? t(
                      "The GST invoice for goods will be available after full payment is verified.",
                      "पूरा भुगतान सत्यापित होने पर सामान का GST बिल मिलेगा।",
                    )
                  : t(
                      "Placing your order opens the payment screen. No money is debited here.",
                      "ऑर्डर करने पर भुगतान स्क्रीन खुलेगी। यहाँ कोई पैसा नहीं कटेगा।",
                    )}
              </p>
            )}
            {error && (
              <p className="s-error" role="alert">
                {error}
              </p>
            )}
            {!confirm ? (
              <button
                className="btn"
                disabled={!!missing.length || ui.busy || ui.cartSaving}
                onClick={() => {
                  if (ui.guest) location.assign("/#cart/import");
                  else moveTo(true);
                }}
              >
                {ui.guest
                  ? t("Sign in to checkout", "चेकआउट के लिए साइन इन करें")
                  : t("Proceed to checkout", "चेकआउट करें")}
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                className="btn"
                disabled={
                  busy ||
                  ui.busy ||
                  ui.cartSaving ||
                  !!missing.length ||
                  !address ||
                  (!!ready && (!state || !buyerName.trim() || !!gstError))
                }
                onClick={sendOrder}
              >
                {busy
                  ? t("Sending…", "भेज रहे हैं…")
                  : price.total === null
                    ? t("Request transport quote", "ट्रांसपोर्ट का चार्ज पूछें")
                    : t("Place order & go to payment", "ऑर्डर करके भुगतान पर जाएँ")}
                <ArrowRight size={17} />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
export default function Shop({ ui }: { ui: any }) {
  if (ui.page === "cart") return <Checkout ui={ui} />;
  if (ui.page === "shop") return <Collection ui={ui} t={ui.t} />;
  return <ProductSearch key={ui.page} ui={ui} />;
}

// Home, room renders and the shop all use the same product list and cart.
function ProductSearch({ ui }: { ui: any }) {
  const { page, t, go } = ui;
  const home = page === "home";
  const [query, setQuery] = useState("");
  const [photo, showPhoto] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [spot, point] = useState<Area | null>(null);
  const [error, setError] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const render = page === "render" || (home && (!!photo || error));
  function clearPhoto() {
    showPhoto(null);
    point(null);
    setError(false);
    setUrl("");
  }
  function clear() {
    setQuery("");
    clearPhoto();
  }
  useEffect(() => {
    if (!photo) {
      setUrl("");
      return;
    }
    const uri = URL.createObjectURL(photo);
    setUrl(uri);
    return () => URL.revokeObjectURL(uri);
  }, [photo]);
  const addPhoto = (f?: File) => {
    if (!f) return;
    setUrl("");
    setQuery("");
    setError(false);
    point(null);
    if (
      f.size > 15 * 1024 * 1024 ||
      !/^image\/(png|jpeg|webp)$/i.test(f.type)
    ) {
      showPhoto(null);
      setError(true);
      return;
    }
    showPhoto(f);
  };
  return (
    <>
      <section className={home ? "ns-shop find-home" : "ns-shop"}>
        {home ? (
          <HomeSearch
            t={t}
            lang={ui.lang}
            query={query}
            change={(q) => {
              if (error) clear();
              setQuery(q);
            }}
            withPhoto={!!photo && !error}
            photoError={error}
            onFile={addPhoto}
            clear={clear}
          />
        ) : (
          <div className="s-heading">
            <h1>{t("Render to Bag", "रेंडर टू बैग")}</h1>
            <button className="s-route" onClick={() => go("shop")}>
              <ShoppingBag size={18} />
              {t("Shop all", "शॉप देखें")}
            </button>
          </div>
        )}
        {render ? (
          <div className="s-render">
            {!home && (
              <input
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={file}
                aria-label={t("Choose photo", "फ़ोटो चुनें")}
                onChange={(e) => {
                  addPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            )}
            {url && !error ? (
              <div className="s-photo">
                <button
                  type="button"
                  aria-label={t(
                    "Choose a region for matching. Use arrow keys to move it.",
                    "मिलान के लिए जगह चुनें। तीर कुंजियों से इसे बदलें।",
                  )}
                  onClick={(e) => {
                    if (!e.detail) {
                      point({ x: 0.5, y: 0.5 });
                      return;
                    }
                    const r = e.currentTarget.getBoundingClientRect();
                    point({
                      x: Math.max(
                        0.15,
                        Math.min(0.85, (e.clientX - r.left) / r.width),
                      ),
                      y: Math.max(
                        0.15,
                        Math.min(0.85, (e.clientY - r.top) / r.height),
                      ),
                    });
                  }}
                  onKeyDown={(e) => {
                    const step: Record<string, number[]> = {
                      ArrowUp: [0, -1],
                      ArrowRight: [1, 0],
                      ArrowDown: [0, 1],
                      ArrowLeft: [-1, 0],
                    };
                    if (!step[e.key]) return;
                    e.preventDefault();
                    const [x, y] = step[e.key];
                    point({
                      x: Math.max(
                        0.15,
                        Math.min(0.85, (spot?.x ?? 0.5) + x * 0.1),
                      ),
                      y: Math.max(
                        0.15,
                        Math.min(0.85, (spot?.y ?? 0.5) + y * 0.1),
                      ),
                    });
                  }}
                >
                  <img alt={t("Your reference", "आपकी फ़ोटो")} src={url} />
                  {spot && (
                    <i
                      style={{
                        left: spot.x * 100 + "%",
                        top: spot.y * 100 + "%",
                      }}
                    />
                  )}
                </button>
                <div className="s-side">
                  <h2>
                    {home
                      ? t("Photo search", "फ़ोटो से खोज")
                      : t("Tap a surface", "फ़ोटो में सतह चुनें")}
                  </h2>
                  <p>
                    {home
                      ? t(
                          "Tap part of the photo to refine the results.",
                          "फ़ोटो के जिस हिस्से जैसा सामान चाहिए, उस पर टैप करें।",
                        )
                      : t(
                          "Compare its colour and texture with available products. Suggestions are visual references. Check size and grade separately.",
                          "सामान के रंग और बनावट से मिलान करें। फ़ोटो से मिले सुझावों का साइज़ और ग्रेड अलग से जाँचें।",
                        )}
                  </p>
                  <div className="s-flex">
                    {spot && (
                      <button className="s-link" onClick={() => point(null)}>
                        {t("Full photo", "पूरी फ़ोटो")}
                      </button>
                    )}
                    {home ? (
                      <button className="s-link" onClick={clearPhoto}>
                        {t("Remove photo", "फ़ोटो हटाएँ")}
                      </button>
                    ) : (
                      <button
                        className="s-route"
                        onClick={() => file.current?.click()}
                      >
                        <Camera size={18} />
                        {t("Change photo", "फ़ोटो बदलें")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              !home && (
                <button
                  className="s-load"
                  onClick={() => file.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addPhoto(e.dataTransfer.files?.[0]);
                  }}
                >
                  <ImagePlus size={35} />
                  <strong>
                    {t(
                      "Choose a render or room photo",
                      "रेंडर या कमरे की फ़ोटो चुनें",
                    )}
                  </strong>
                  <span>
                    {t(
                      "Find materials by colour and texture. Your photo stays on this device.",
                      "रंग और बनावट से सामान खोजें। फ़ोटो इसी डिवाइस पर रहती है।",
                    )}
                  </span>
                  <small>JPG · PNG · WebP · 15 MB</small>
                </button>
              )
            )}
            {error && (
              <p role="alert" className="s-error">
                {t(
                  "Could not compare this image. Use a JPG, PNG or WebP up to 15 MB and try again.",
                  "मिलान नहीं हुआ। 15 MB तक की JPG, PNG या WebP फ़ोटो फिर चुनें।",
                )}
              </p>
            )}
          </div>
        ) : null}
      </section>
      {((!render && !!query.trim()) || (!!url && !error)) && (
        <Collection ui={ui} t={t} quick={query} photoURL={url} spot={spot} />
      )}
    </>
  );
}
