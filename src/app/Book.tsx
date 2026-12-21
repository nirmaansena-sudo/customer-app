"use client";

import { useState, type FormEvent } from "react";
import {
  Armchair,
  CalendarDays,
  Calculator,
  ClipboardCheck,
  Compass,
  FolderPlus,
  HardHat,
  MapPin,
  PencilRuler,
  Ruler,
  Upload,
  Users,
} from "lucide-react";

import {
  defaultRates,
  requestRate,
  services,
  skills,
  trades,
  type Rates,
} from "./rates";

import Estimator from "./Estimator";
import type { Seed } from "./estimate";
type Pair = readonly [string, string, string?];
type T = (english: string, hindi: string) => string;
type Address = {
  id: string;
  permanent?: boolean;
  label: string;
  line: string;
  city: string;
  pin: string;
};
type Project = {
  id: string;
  title: string;
  kind: string;
  status: string;
  locked?: boolean;
  addressId?: string;
  address?: Address;
};
const fmt = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
const routes = {
  visit: [
    CalendarDays,
    "Book a site visit",
    "साइट विज़िट बुक करें",
    "Measurements, materials and a quote",
    "माप, मटेरियल और कोटेशन",
  ],
  labour: [
    Users,
    "Book skilled labour",
    "कारीगर बुक करें",
    "Choose a trade, crew size and dates",
    "काम, कारीगरों की संख्या और तारीख़ चुनें",
  ],
  contractor: [
    HardHat,
    "Specialist contractor",
    "स्पेशलिस्ट कॉन्ट्रैक्टर",
    "Order work for a specific trade",
    "किसी एक काम का ऑर्डर दें",
  ],
  furniture: [
    Armchair,
    "Custom furniture",
    "कस्टम फ़र्नीचर",
    "Share a sketch, photo or measurements",
    "स्केच, फ़ोटो या माप भेजें",
  ],
  service: [
    Compass,
    "Professional services",
    "प्रोफ़ेशनल सेवाएँ",
    "Architecture, interiors and supervision",
    "आर्किटेक्चर, इंटीरियर और सुपरविज़न",
  ],
  estimate: [
    Calculator,
    "Cost estimator",
    "लागत का अनुमान",
    "Full home, painting, carpentry and more",
    "पूरा घर, पेंटिंग, कारपेंट्री और अन्य काम",
  ],
  new: [
    FolderPlus,
    "Start a new project",
    "नया प्रोजेक्ट शुरू करें",
    "Save your site, scope and budget",
    "साइट, काम और बजट दर्ज करें",
  ],
} as const;
type Page = keyof typeof routes;
const scopes: Pair[] = [
  ["Turnkey interiors", "टर्नकी इंटीरियर"],
  ["Specialist contractor", "स्पेशलिस्ट कॉन्ट्रैक्टर"],
];
const slots = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
const istDate = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const sunday = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay() === 0;
const openDay = () => istDate(sunday(istDate(1)) ? 2 : 1);
function Options({ list, t }: { list: Pair[]; t: T }) {
  return (
    <>
      {list.map(([en, hi]) => (
        <option key={en} value={en}>
          {t(en, hi)}
        </option>
      ))}
    </>
  );
}
function VisitInfo({ t, rates }: { t: T; rates: Rates }) {
  const visitFee = fmt(rates.visit);
  return (
    <section className="nb-info">
      <div className="nb-row">
        <b>{t("Site visit", "साइट विज़िट")}</b>
        <strong>
          {visitFee} <small>{t("incl. GST", "GST सहित")}</small>
        </strong>
      </div>
      <div className="nb-line">
        <Ruler size={19} />
        {t(
          "Site measurements and budget planning",
          "साइट की माप और बजट की योजना",
        )}
      </div>
      <div className="nb-line">
        <PencilRuler size={19} />
        {t(
          "Material selection and a detailed quotation",
          "मटेरियल का चयन और विस्तृत कोटेशन",
        )}
      </div>
      <div className="nb-line">
        <ClipboardCheck size={19} />
        {t(
          "Once you approve the quote, we share the agreement.",
          "कोटेशन मंज़ूर होने पर हम एग्रीमेंट भेजेंगे।",
        )}
      </div>
      <p>
        {t(
          `After signing, the ${visitFee} paid for your visit is credited towards your next payment.`,
          `एग्रीमेंट साइन होने पर विज़िट के लिए चुकाए ${visitFee} अगले भुगतान में एडजस्ट होंगे।`,
        )}
      </p>
      <div className="nb-row nb-rule">
        <b>{t("3D design", "3D डिज़ाइन")}</b>
        <strong>{fmt(rates.design)}</strong>
      </div>
      <small>
        {t(
          "The design fee includes three rounds of approval.",
          "डिज़ाइन फ़ीस में मंज़ूरी के तीन राउंड शामिल हैं।",
        )}
      </small>
    </section>
  );
}
function BookingMenu({ ui }: { ui: any }) {
  const { t, go } = ui;
  return (
    <>
      <h1>{t("Book", "बुक करें")}</h1>
      <button className="nb-primary" onClick={() => go("visit", ui.id)}>
        <span className="nb-row">
          <CalendarDays size={24} />
          <span>
            {fmt(ui.rates?.visit ?? defaultRates.visit)} ·{" "}
            {t("incl. GST", "GST सहित")}
          </span>
        </span>
        <strong>{t("Book a site visit", "साइट विज़िट बुक करें")}</strong>
        <span>
          {t(
            "Plan the budget, select materials and get an itemised quote.",
            "बजट तय करें, मटेरियल चुनें और आइटम के हिसाब से कोटेशन लें।",
          )}
        </span>
      </button>
      <div className="nb-menu">
        {(Object.keys(routes) as Page[])
          .filter((k) => k !== "visit")
          .map((k) => {
            const [Icon, en, hi, enSub, hiSub] = routes[k];
            return (
              <button
                type="button"
                key={k}
                className="nb-tile"
                onClick={() => go(k, ui.id)}
              >
                <span className="nb-icon">
                  <Icon size={21} />
                </span>
                <span>
                  <b>{t(en, hi)}</b>
                  <small>{t(enSub, hiSub)}</small>
                </span>
              </button>
            );
          })}
      </div>
    </>
  );
}
function RequestForm({ ui, seed }: { ui: any; seed?: Seed }) {
  const { t } = ui;
  const rates: Rates = ui.rates ?? defaultRates;
  const kind = ui.page as Page;
  const [Icon, en, hi] = routes[kind];
  const fresh = kind === "new",
    visit = kind === "visit",
    labor = kind === "labour",
    furniture = kind === "furniture",
    service = kind === "service",
    contract = kind === "contractor";
  const addresses: Address[] = ui.user.addresses ?? [];
  const projects: Project[] = ui.records.filter(
    (r: Project) =>
      r.kind === "new" &&
      !r.locked &&
      !["Delivered", "Completed", "Cancelled"].includes(r.status),
  );
  const current = projects.find((p) => p.id === ui.id);
  const [link, setLink] = useState(fresh ? "" : current?.id || "");
  const unavailable = !!link && !projects.some((p) => p.id === link);
  function projectAddress(project?: Project) {
    return addresses.find(
      (a) =>
        a.id === (project?.addressId || project?.address?.id) ||
        (a.line === project?.address?.line && a.pin === project?.address?.pin),
    )?.id;
  }
  const [address, setAddress] = useState(
    projectAddress(current) ||
      addresses.find((a) => a.permanent)?.id ||
      addresses[0]?.id ||
      "",
  );
  const [scope, setScope] = useState(seed?.scope ?? scopes[0][0]);
  const [offer, setOffer] = useState(services[0][0]);
  const [trade, setTrade] = useState(seed?.trade || "");
  const [workers, setWorkers] = useState("1");
  const [days, setDays] = useState("1");
  const applied = requestRate(
    kind,
    { trade, workers, days, service: offer },
    rates,
  );
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(visit ? openDay() : "");
  const [error, setError] = useState("");
  const [upload, setUpload] = useState<File>();
  const specialist = contract || ((fresh || visit) && scope === scopes[1][0]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const form = new FormData(e.currentTarget);
    const title = String(form.get("title") || "").trim();
    const details: Record<string, string> = {};
    form.forEach((value, key) => {
      if (typeof value === "string" && value.trim() && key !== "title")
        details[key] = value.trim();
    });
    if (fresh && !title)
      return setError(t("Name your project.", "अपने प्रोजेक्ट का नाम लिखें।"));
    if (unavailable)
      return setError(
        t(
          "Choose an active project or select No project.",
          "कोई चालू प्रोजेक्ट चुनें या ‘बिना प्रोजेक्ट के’ चुनें।",
        ),
      );
    if (visit && (!day || sunday(day) || day < istDate(1)))
      return setError(
        t(
          "Choose a future date from Monday to Saturday.",
          "आगे की किसी सोमवार से शनिवार की तारीख़ चुनें।",
        ),
      );
    if (!addresses.some((a) => a.id === address))
      return setError(t("Choose a site address.", "साइट का पता चुनें।"));
    if (
      ((contract && !seed) ||
        furniture ||
        Object.values(details).includes("Other")) &&
      !details.notes
    )
      return setError(
        t("Describe what you need.", "कृपया बताएँ कि आपको क्या चाहिए।"),
      );
    if (
      upload &&
      (upload.size > 5 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
          upload.type,
        ))
    )
      return setError(
        t(
          "Choose a JPG, PNG, WebP or PDF up to 5 MB.",
          "5 MB तक की JPG, PNG, WebP या PDF फ़ाइल चुनें।",
        ),
      );
    if (seed) {
      if (seed.trade) details.trade = seed.trade;
      else details.scope = seed.scope;
      if (seed.area) details.areaSqFt = seed.area;
      details.estimate = seed.summary;
    }
    const label =
      details.trade || details.service || details.item || details.scope;
    const name =
      label === details.item
        ? undefined
        : [...skills, ...trades, ...services, ...scopes].find(
            ([v]) => v === label,
          );
    const subtitle = name ? t(name[0], name[1]) : label;
    const requestTitle = fresh
      ? title
      : [t(en, hi), subtitle].filter(Boolean).join(" · ");
    setBusy(true);
    try {
      await ui.create({
        kind,
        title: requestTitle,
        addressId: address,
        details,
        ...(applied ? { expectedRate: applied.price } : {}),
        ...(visit ? { expectedDesign: rates.design } : {}),
        ...(link ? { parent: link } : {}),
        ...(upload ? { file: upload } : {}),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Please try again.", "फिर कोशिश करें।"),
      );
    } finally {
      setBusy(false);
    }
  }
  const dateError = visit && day && sunday(day);
  return (
    <>
      <div className="nb-line nb-heading">
        <span className="nb-icon">
          <Icon size={23} />
        </span>
        <h1>{t(en, hi)}</h1>
      </div>
      {visit && <VisitInfo t={t} rates={rates} />}
      <form className="nb-form card" onSubmit={submit}>
        {fresh && (
          <>
            <label className="field">
              {t("Project name", "प्रोजेक्ट का नाम")}
              <input
                name="title"
                required
                maxLength={70}
                placeholder={t(
                  "e.g. Vaishali Nagar home",
                  "जैसे, वैशाली नगर का घर",
                )}
              />
            </label>
            <label className="field">
              {t("Property type", "प्रॉपर्टी का प्रकार")}
              <select
                name="property"
                defaultValue={
                  seed && seed.scope !== "Turnkey interiors"
                    ? "House / villa"
                    : "Apartment"
                }
              >
                <Options
                  t={t}
                  list={[
                    ["Apartment", "फ़्लैट"],
                    ["House / villa", "घर या विला"],
                    ["Office", "ऑफ़िस"],
                    ["Café / restaurant", "कैफ़े या रेस्टोरेंट"],
                    ["Shop / showroom", "दुकान या शोरूम"],
                    ["Other", "अन्य"],
                  ]}
                />
              </select>
            </label>
          </>
        )}
        {!seed && (visit || fresh) && (
          <label className="field">
            {t("Scope of work", "काम का दायरा")}
            <select
              name="scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <Options t={t} list={scopes} />
              {fresh && (
                <Options
                  t={t}
                  list={[
                    ["Turnkey home", "टर्नकी · निर्माण और इंटीरियर"],
                    ["Construction", "निर्माण"],
                    ["Renovation", "रिनोवेशन"],
                    ["Supervision only", "सिर्फ़ सुपरविज़न"],
                  ]}
                />
              )}
            </select>
          </label>
        )}
        {!seed && (specialist || labor) && (
          <label className="field">
            {t("Trade", "किस काम के लिए")}
            <select
              name="trade"
              value={trade}
              onChange={(e) => setTrade(e.target.value)}
              required
            >
              <option value="" disabled>
                {t("Select a trade", "काम चुनें")}
              </option>
              <Options list={labor ? skills : trades} t={t} />
            </select>
          </label>
        )}
        {labor && (
          <div className="nb-pair">
            <label className="field">
              {t("Workers", "कारीगरों की संख्या")}
              <input
                name="workers"
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                required
                value={workers}
                onChange={(e) => setWorkers(e.target.value)}
              />
            </label>
            <label className="field">
              {t("Days", "दिन")}
              <input
                name="days"
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
          </div>
        )}
        {service && (
          <>
            <label className="field">
              {t("Service", "सेवा")}
              <select
                name="service"
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
              >
                <Options list={services} t={t} />
              </select>
            </label>
          </>
        )}
        {!visit && applied && (
          <div className="nb-info" aria-live="polite">
            {applied.id === "design" ? (
              <b>
                {t(
                  `${fmt(applied.price)} includes three approval rounds.`,
                  `${fmt(applied.price)} में मंज़ूरी के तीन राउंड शामिल हैं।`,
                )}
              </b>
            ) : !applied.price ? (
              <p>
                {t(
                  "The team will quote a price after reviewing your request.",
                  "आपकी ज़रूरत देखकर टीम कीमत बताएगी।",
                )}
              </p>
            ) : (
              <>
                {labor && (
                  <p>
                    {t(
                      `${fmt(applied.price)} per worker per day × ${workers} ${workers === "1" ? "worker" : "workers"} × ${days} ${days === "1" ? "day" : "days"}`,
                      `${fmt(applied.price)} प्रति कारीगर प्रति दिन × ${workers} कारीगर × ${days} दिन`,
                    )}
                  </p>
                )}
                <div className="nb-row">
                  <b>
                    {labor
                      ? t("Labour estimate", "मज़दूरी का अनुमान")
                      : t("Starting fee", "शुरुआती फ़ीस")}
                  </b>
                  <strong>{fmt(applied.total)}</strong>
                </div>
                <small>
                  {t(
                    "The team will confirm your final quote.",
                    "अंतिम कोटेशन की पुष्टि टीम करेगी।",
                  )}
                </small>
              </>
            )}
          </div>
        )}
        {furniture && (
          <>
            <label className="field">
              {t("Furniture", "फ़र्नीचर")}
              <input
                name="item"
                required
                maxLength={45}
                pattern=".*\S.*"
                placeholder={t(
                  "e.g. Six-seat dining table",
                  "जैसे, छह सीटों की डाइनिंग टेबल",
                )}
              />
            </label>
            <label className="field">
              {t("Dimensions, if known", "माप, अगर पता हो")}
              <input
                name="dimensions"
                maxLength={80}
                placeholder={t(
                  "Length × width × height, with units",
                  "लंबाई × चौड़ाई × ऊँचाई, यूनिट के साथ",
                )}
              />
            </label>
          </>
        )}
        {!seed && (fresh || contract || visit || service) && (
          <label className="field">
            {t(
              "Approx. area in sq ft (optional)",
              "अनुमानित क्षेत्रफल, वर्ग फ़ुट (वैकल्पिक)",
            )}
            <input
              name="areaSqFt"
              type="number"
              step="0.01"
              min={1}
              max={10000000}
              inputMode="decimal"
              placeholder="1,200"
            />
          </label>
        )}
        {!labor && (
          <label className="field">
            {seed
              ? t(
                  "Your spending limit in ₹ (optional)",
                  "आपकी बजट सीमा, रुपये में (वैकल्पिक)",
                )
              : t("Budget in ₹ (optional)", "बजट, रुपये में (वैकल्पिक)")}
            <input
              name="budget"
              type="number"
              min={1}
              inputMode="numeric"
              max={9999999999}
              placeholder={t("Enter an approximate amount", "अनुमानित राशि लिखें")}
            />
          </label>
        )}
        {!fresh && (projects.length > 0 || unavailable) && (
          <label className="field">
            {t("Link to a project (optional)", "प्रोजेक्ट से जोड़ें (वैकल्पिक)")}
            <select
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setError("");
                const a = projectAddress(
                  projects.find((p) => p.id === e.target.value),
                );
                if (a && addresses.some((x) => x.id === a)) setAddress(a);
              }}
            >
              {unavailable && (
                <option value={link} disabled>
                  {t("Project no longer available", "यह प्रोजेक्ट अब उपलब्ध नहीं है")}
                </option>
              )}
              <option value="">{t("No project", "बिना प्रोजेक्ट के")}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {visit && !link && (
          <small>
            {t(
              "For a standalone visit, approve the agreement here and ask the team to issue your next bill under the same booking ID so the paid visit fee is credited.",
              "बिना प्रोजेक्ट की विज़िट के लिए इसी बुकिंग में एग्रीमेंट मंज़ूर करें। टीम से अगला बिल इसी बुकिंग आईडी पर बनवाएँ, ताकि चुकाई गई विज़िट फ़ीस उसमें घट जाए।",
            )}
          </small>
        )}
        <label className="field">
          <span className="nb-line">
            <MapPin size={17} />
            {t("Site address", "साइट का पता")}
          </span>
          <select
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          >
            <option value="" disabled>
              {t("Choose address", "पता चुनें")}
            </option>
            {addresses.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} · {a.line}, {a.city}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="nb-link"
          onClick={() => ui.go("addresses")}
        >
          {t("Manage addresses", "पते जोड़ें या बदलें")}
        </button>
        {!fresh && (
          <>
            <label className="field">
              {visit
                ? t("Visit date · Mon–Sat", "विज़िट की तारीख़ · सोम–शनि")
                : labor
                  ? t("Preferred start date", "काम शुरू करने की तारीख़")
                  : t("Preferred date (optional)", "पसंदीदा तारीख़ (वैकल्पिक)")}
              <input
                type="date"
                name="date"
                required={visit || labor}
                min={istDate(visit ? 1 : 0)}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            {dateError && (
              <span className="nb-error" role="alert">
                {t(
                  "Visits are closed on Sundays.",
                  "रविवार को विज़िट नहीं होती।",
                )}
              </span>
            )}
            {visit && (
              <fieldset>
                <legend>
                  {t(
                    "Preferred time · 90 minutes, IST",
                    "पसंदीदा समय · 90 मिनट, भारतीय समय",
                  )}
                </legend>
                <div className="nb-slots">
                  {slots.map((v) => (
                    <label key={v}>
                      <input type="radio" name="slot" value={v} required />
                      <span>{v}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </>
        )}
        <label className="field">
          {seed
            ? t("Extra notes", "और जानकारी")
            : t("What do you need?", "आपको क्या काम करवाना है?")}{" "}
          {(seed || !(contract || furniture)) && t("(optional)", "(वैकल्पिक)")}
          <textarea
            name="notes"
            required={!seed && (contract || furniture)}
            maxLength={750}
            rows={3}
            placeholder={
              furniture
                ? t(
                    "Material, finish, quantity and use",
                    "मटेरियल, फ़िनिश, संख्या और इस्तेमाल",
                  )
                : t("Describe your requirements", "काम की जानकारी लिखें")
            }
          />
        </label>
        {(furniture || contract || service || fresh) && (
          <label className="field">
            <span className="nb-line">
              <Upload size={17} />
              {t("Photo or drawing (optional)", "फ़ोटो या ड्रॉइंग (वैकल्पिक)")}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setUpload(e.target.files?.[0])}
            />
            <small>
              JPG, PNG, WebP, PDF · {t("up to 5 MB", "अधिकतम 5 MB")}
            </small>
          </label>
        )}
        {error && (
          <p role="alert" className="nb-error">
            {error}
          </p>
        )}
        <button
          className="btn gold"
          disabled={busy || !!dateError}
          type="submit"
        >
          {busy
            ? t("Saving…", "सेव हो रहा है…")
            : fresh
              ? t("Create project", "प्रोजेक्ट बनाएँ")
              : visit
                ? t(
                    `Request visit · ${fmt(rates.visit)}`,
                    `विज़िट की रिक्वेस्ट भेजें · ${fmt(rates.visit)}`,
                  )
                : contract
                  ? t("Request contractor", "कॉन्ट्रैक्टर की रिक्वेस्ट भेजें")
                  : t("Send request", "रिक्वेस्ट भेजें")}
        </button>
        <small>
          {fresh
            ? t(
                "You can book a site visit after creating the project.",
                "प्रोजेक्ट बनाने के बाद साइट विज़िट बुक कर सकते हैं।",
              )
            : t(
                "Nirmaan Sena will confirm your request. No payment is collected now.",
                "निर्माण सेना आपकी रिक्वेस्ट की पुष्टि करेगी। अभी भुगतान नहीं लिया जाएगा।",
              )}
        </small>
      </form>
    </>
  );
}
export default function Book({ ui }: { ui: any }) {
  return (
    <div className="ns-book">
      {ui.page === "book" ? (
        <BookingMenu ui={ui} />
      ) : ui.page === "estimate" ? (
        <Estimator
          ui={ui}
          request={(seed) => (
            <RequestForm
              ui={{ ...ui, page: seed.trade ? "contractor" : "new" }}
              seed={seed}
            />
          )}
        />
      ) : (
        <RequestForm ui={ui} key={ui.page + ":" + ui.id} />
      )}
    </div>
  );
}
