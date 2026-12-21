"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  House,
  PaintRoller,
  Hammer,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Plus,
  Trash2,
  SlidersHorizontal,
  ListChecks,
} from "lucide-react";
import { defaultRates, levels, type Rates } from "./rates";
import { specialties, type Specialty } from "./specialties";
import {
  homeCost,
  homeSeed,
  initialHome,
  maxEntries,
  money,
  newEntry,
  numberText,
  quantity,
  specs,
  tradeCost,
  tradeSeed,
  type Entry,
  type Home,
  type Seed,
} from "./estimate";

type T = (english: string, hindi: string) => string;
const tabs = [
  ["Full home", "पूरा घर", House],
  ["Painting", "पेंटिंग", PaintRoller],
  ["Carpentry", "कारपेंट्री", Hammer],
  ["More work", "अन्य काम", LayoutGrid],
] as const;
const noQuote = (t: T) =>
  t(
    "This is an estimate, not a final budget.",
    "यह अनुमानित बजट है, अंतिम बजट नहीं।",
  );
const inputError = (t: T, whole = false) =>
  whole
    ? t("Enter a whole number from 1 to 9,999.", "1 से 9,999 तक पूरी संख्या लिखें।")
    : t(
        "Enter 1 to 10,00,000 with up to two decimals.",
        "1 से 10,00,000 तक लिखें। दशमलव के बाद दो अंक तक रख सकते हैं।",
      );

function Measure({
  t,
  label,
  value,
  unit,
  change,
  whole = false,
  hint,
  error,
}: {
  t: T;
  label: string;
  value: string;
  unit: string;
  change: (s: string) => void;
  whole?: boolean;
  hint: string;
  error?: string;
}) {
  const invalid =
    error || (value && !quantity(value, whole) ? inputError(t, whole) : "");
  return (
    <label className="field es-measure">
      {label}
      <span>
        <input
          type="text"
          inputMode={whole ? "numeric" : "decimal"}
          autoComplete="off"
          maxLength={15}
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) =>
            change(
              e.target.value
                .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
                .trim(),
            )
          }
          aria-invalid={!!invalid}
          placeholder={hint}
        />
        <i>{unit}</i>
      </span>
      {invalid && <em role="alert">{invalid}</em>}
    </label>
  );
}

function Details({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="es-details">
      <summary>
        {icon}
        {label}
        <ChevronDown size={17} />
      </summary>
      <div>{children}</div>
    </details>
  );
}

function HomeFields({
  t,
  h,
  c,
  update,
  rates,
}: {
  t: T;
  h: Home;
  c: ReturnType<typeof homeCost>;
  update: (p: Partial<Home>) => void;
  rates: Rates;
}) {
  const sqft = t("sq ft", "वर्ग फ़ुट");
  return (
    <>
      <label className="field">
        {t("Scope of work", "क्या करवाना है?")}
        <select
          value={h.scope}
          onChange={(e) => update({ scope: e.target.value as Home["scope"] })}
        >
          <option value="turnkey">
            {t(
              "Turnkey · construction + interiors",
              "टर्नकी · निर्माण और इंटीरियर",
            )}
          </option>
          <option value="build">{t("Construction only", "सिर्फ़ निर्माण")}</option>
          <option value="interior">
            {t("Interiors only", "सिर्फ़ इंटीरियर")}
          </option>
        </select>
      </label>
      <div className={c.fit ? "es-pair" : ""}>
        <Measure
          t={t}
          label={
            c.build
              ? t("Total built-up area", "कुल निर्मित एरिया")
              : t("Carpet area", "कारपेट एरिया")
          }
          unit={sqft}
          value={h.area}
          change={(area) => update({ area })}
          hint="1200"
        />
        {c.fit && (
          <label className="field">
            {t("Home size", "घर का साइज़")}
            <select
              value={h.beds}
              onChange={(e) => update({ beds: +e.target.value })}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} BHK
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {c.build && (
        <small className="es-hint">
          {t(
            "Add up the built-up area of all floors.",
            "सभी मंज़िलों का बना हुआ एरिया जोड़कर लिखें।",
          )}
        </small>
      )}
      <div className="field">
        {t("Finish", "फ़िनिश")}
        <div
          className="es-level"
          role="group"
          aria-label={t("Finish", "फ़िनिश")}
        >
          {levels.map(([en, hi, key], i) => (
            <button
              key={key}
              aria-pressed={h.tier === i}
              onClick={() => update({ tier: i, selections: {} })}
            >
              {t(en, hi)}
              {h.scope === "build" && (
                <span>
                  {money(rates[key])}/{sqft}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="es-options">
        {c.build && (
          <Details
            icon={<SlidersHorizontal size={17} />}
            label={t("Choose materials", "मटेरियल चुनें")}
          >
            <small>
              {t(
                "Your finish fills in all 13 choices. Change any one to adjust its share of the construction estimate.",
                "फ़िनिश से सभी 13 मटेरियल चुने जाते हैं। कोई भी विकल्प बदलने पर निर्माण के उसी हिस्से का खर्च बदलेगा।",
              )}
            </small>
            <div className="es-grid">
              {specs.map(([name, , options], i) => (
                <label className="field" key={name[0]}>
                  {t(...name)}
                  <select
                    value={c.materials[i].tier}
                    onChange={(e) =>
                      update({
                        selections: {
                          ...h.selections,
                          [name[0]]: +e.target.value,
                        },
                      })
                    }
                  >
                    {options.map((o, n) => (
                      <option key={n} value={n}>
                        {t(...o)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {Object.keys(h.selections).length > 0 && (
              <button
                className="es-link"
                onClick={() => update({ selections: {} })}
              >
                <RotateCcw size={14} />
                {t("Restore finish choices", "फ़िनिश के विकल्प वापस लाएँ")}
              </button>
            )}
          </Details>
        )}
        {c.fit && (
          <Details
            icon={<ListChecks size={18} />}
            label={t("Select interior items", "इंटीरियर के आइटम चुनें")}
          >
            {c.build && (
              <>
                <Measure
                  t={t}
                  label={t("Carpet area (optional)", "कारपेट एरिया (वैकल्पिक)")}
                  value={h.carpet}
                  unit={sqft}
                  hint={String(c.suggested || "")}
                  change={(carpet) => update({ carpet })}
                  error={
                    c.carpet > c.area
                      ? t(
                          "Cannot exceed built-up area.",
                          "निर्मित एरिया से अधिक नहीं हो सकता।",
                        )
                      : ""
                  }
                />
                <small>
                  {t(
                    "If blank, we use 80% of built-up area. Paint and electrical work are included in construction.",
                    "खाली छोड़ने पर निर्मित एरिया का 80% लेंगे। पेंट और बिजली का काम निर्माण में शामिल है।",
                  )}
                </small>
              </>
            )}
            <div>
              {c.furniture.map((l) => (
                <label key={l.id} className="es-check">
                  <input
                    type="checkbox"
                    checked={l.checked}
                    onChange={() =>
                      update({
                        skipped: l.checked
                          ? [...h.skipped, l.id]
                          : h.skipped.filter((id) => id !== l.id),
                      })
                    }
                  />
                  <span>{t(...l.name)}</span>
                  <b>{money(l.amount)}</b>
                </label>
              ))}
            </div>
            <small>
              {t("Interior base rates × ", "इंटीरियर के बेस रेट × ")}
              {c.factor}
            </small>
          </Details>
        )}
      </div>
      {c.fit && !c.inside && (
        <span role="alert" className="nb-error">
          {t(
            "Select at least one interior item.",
            "इंटीरियर का कम से कम एक आइटम चुनें।",
          )}
        </span>
      )}
      {c.build &&
        c.fit &&
        h.carpet !== "" &&
        (!c.carpet || c.carpet > c.area) && (
          <span className="nb-error">
            {t(
              "Check carpet area under Select interior items.",
              "इंटीरियर के आइटम में कारपेट एरिया जाँचें।",
            )}
          </span>
        )}
    </>
  );
}

function TradeFields({
  t,
  s,
  rows,
  c,
  update,
}: {
  t: T;
  s: Specialty;
  rows: Entry[];
  c: ReturnType<typeof tradeCost>;
  update: (e: Entry[]) => void;
}) {
  const paint = s.trade === "Painting";
  const patch = (i: number, p: Partial<Entry>) =>
    update(rows.map((row, n) => (n === i ? { ...row, ...p } : row)));
  const add = () => {
    const unused = s.items.findIndex((_, i) => !rows.some((r) => r.item === i));
    update([...rows, newEntry(Math.max(unused, 0))]);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(".es-entry:last-of-type")
        ?.scrollIntoView({ block: "nearest" }),
    );
  };
  let next = t("Add another item", "एक और आइटम जोड़ें");
  if (paint) next = t("Add another surface", "एक और सतह जोड़ें");
  return (
    <>
      {c.lines.map(({ item, finish, rate, unit, size, whole, subtotal }, i) => {
        const hint = item.hint || s.hint;
        return (
          <section className="es-entry" key={i}>
            {rows.length > 1 && (
              <div className="es-row">
                <b>
                  {paint ? t("Surface", "सतह") : t("Item", "आइटम")} {i + 1}
                </b>
                <button
                  className="es-remove"
                  onClick={() => update(rows.filter((_, k) => k !== i))}
                >
                  <Trash2 size={15} />
                  {t("Remove", "हटाएँ")}
                </button>
              </div>
            )}
            {s.items.length > 1 && (
              <label className="field">
                {paint ? t("Surface", "सतह") : t("Item", "आइटम")}
                <select
                  value={rows[i].item}
                  onChange={(e) => {
                    const n = +e.target.value;
                    patch(i, {
                      item: n,
                      finish: 0,
                      amount:
                        s.items[n].unit === item.unit ? rows[i].amount : "",
                    });
                  }}
                >
                  {s.items.map((it, n) => (
                    <option key={n} value={n}>
                      {t(...it.name)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {item.choices.length > 1 ? (
              <label className="field">
                {paint
                  ? t("Paint or texture", "पेंट या टेक्सचर")
                  : s.trade === "Waterproofing"
                    ? t("Surface", "सतह")
                    : t("Material or type", "मटेरियल या प्रकार")}
                <select
                  value={rows[i].finish}
                  onChange={(e) => patch(i, { finish: +e.target.value })}
                >
                  {item.choices.map((f, n) => (
                    <option key={f.id} value={n}>
                      {t(...f.label)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              s.items.length === 1 && <b>{t(...item.name)}</b>
            )}
            <Measure
              t={t}
              label={
                whole
                  ? t("Quantity", "संख्या")
                  : item.unit === "length"
                    ? t("Length", "लंबाई")
                    : paint
                      ? t("Paintable area", "पेंट का एरिया")
                      : s.trade === "Carpentry"
                        ? t("Front area", "सामने का एरिया")
                        : t("Area", "एरिया")
              }
              unit={t(...unit)}
              value={rows[i].amount}
              whole={whole}
              change={(amount) => patch(i, { amount })}
              hint={whole ? "1" : paint ? "500" : "60"}
            />
            {hint && <small className="es-hint">{t(...hint)}</small>}
            <div className="es-price">
              <span>
                {item.choices.length === 1 &&
                  item.name[0] !== finish.label[0] && (
                    <>{t(...finish.label)} · </>
                  )}
                {money(rate)} / {t(...unit)}
              </span>
              {size > 0 && <b>{money(subtotal)}</b>}
            </div>
          </section>
        );
      })}
      {rows.length < maxEntries && (
        <button className="es-link es-add" onClick={add}>
          <Plus size={18} />
          {next}
        </button>
      )}
    </>
  );
}

// Simple architectural elevation drawn for the budget panel.
function Elevation() {
  return (
    <svg
      className="es-drawing"
      viewBox="0 0 236 135"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      <path
        opacity=".52"
        strokeDasharray="3 3"
        d="M0 113h235M41 134V46M223 134V5M116 131V2M28 39h206M57 14h179"
      />
      <path d="M4 116h232M14 112h220M41 109V61h67V16h113v93M108 60h117v7H108v42M220 67v42M103 16v-5h123v5zM30 61v-6h75v6H30M70 54V38h37m-37 5h36M57 67h26v44H57zM70 67v44M117 26h62v26h-62zM135 26v26m14-26v26m14-26v26M112 43h71v16M125 43v16m20-16v16m20-16v16M119 72h28v40M120 84h27m-27 10h27m-27 8h27M155 76h56v31h-56zM169 76v31m14-31v31m14-31v31" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${188 + 3.7 * i} 23v37`} />
      ))}
      <path d="M29 112V77m0 26-8-9m8-4 7-7M26 101C3 100 19 83 15 76c1-24 21-21 21-2 12 7 7 26-4 27M97 112V84m-1 17c-16 0-8-20 0-25 8 6 14 25 1 25" />
    </svg>
  );
}

export default function Estimator({
  ui,
  request,
}: {
  ui: { t: T; rates?: Rates };
  request: (seed: Seed) => ReactNode;
}) {
  const { t } = ui,
    rates = { ...defaultRates, ...ui.rates };
  const [tab, setTab] = useState(0),
    [other, setOther] = useState(2);
  const [home, setHome] = useState(initialHome);
  const [baskets, setBaskets] = useState<Record<string, Entry[]>>({});
  const result = useRef<HTMLElement>(null);
  const [seed, setSeed] = useState<Seed>();
  const s = specialties[tab === 3 ? other : tab === 2 ? 1 : 0];
  const rows = baskets[s.trade] ?? [newEntry()];
  const h = homeCost(home, rates),
    c = tradeCost(s, rows, rates);
  const { total, valid } = tab ? c : h;
  const start = (selected?: Seed) => {
    setSeed(selected);
    window.scrollTo(0, 0);
  };
  const reset = () => {
    if (!tab) setHome({ ...initialHome, area: "" });
    else setBaskets({ ...baskets, [s.trade]: [newEntry()] });
  };
  if (seed)
    return (
      <>
        <button className="es-link" onClick={() => start()}>
          <ArrowLeft size={17} />
          {t("Edit estimate", "अनुमान बदलें")}
        </button>
        <div className="nb-info">
          <div className="es-row">
            <b>{t("Estimated budget", "अनुमानित बजट")}</b>
            <strong>{money(seed.total)}</strong>
          </div>
          <small>{noQuote(t)}</small>
          <div>
            {seed.trade
              ? t(...s.title)
              : home.scope === "turnkey"
                ? t("Turnkey home", "टर्नकी घर")
                : h.build
                  ? t("Construction", "निर्माण")
                  : t("Interiors", "इंटीरियर")}
            {seed.area && (
              <>
                {" "}
                · {numberText(+seed.area)} {t("sq ft", "वर्ग फ़ुट")}
              </>
            )}
          </div>
          <small>
            {t(
              "Your selected items and measurements will be attached.",
              "आपने जो आइटम और माप चुने हैं, वे साथ भेजे जाएँगे।",
            )}
          </small>
        </div>
        {request(seed)}
      </>
    );
  const sqft = t("sq ft", "वर्ग फ़ुट");
  return (
    <div className="es">
      <div className="es-row es-title">
        <div>
          <h1>{t("Cost estimator", "लागत का अनुमान")}</h1>
          <span>
            <MapPin size={15} />
            {t("Jaipur rates", "जयपुर के रेट")}
          </span>
        </div>
        <button className="es-link" onClick={reset}>
          <RotateCcw size={15} />
          {t("Reset", "रीसेट")}
        </button>
      </div>
      <div className="es-body">
        <section className="card es-form">
          {valid && (
            <button
              type="button"
              className="es-shortcut"
              onClick={() => {
                result.current?.focus({ preventScroll: true });
                result.current?.scrollIntoView({ block: "start" });
              }}
            >
              {t("Estimated budget", "अनुमानित बजट")} <b>{money(total)}</b>
              <ChevronDown size={16} />
            </button>
          )}
          <div
            className="es-tabs"
            role="group"
            aria-label={t("Type of work", "काम का प्रकार")}
          >
            {tabs.map(([en, hi, Icon], n) => (
              <button
                key={en}
                aria-pressed={tab === n}
                onClick={() => setTab(n)}
              >
                <Icon size={23} strokeWidth={1.7} />
                {t(en, hi)}
              </button>
            ))}
          </div>
          {tab === 3 && (
            <label className="field">
              {t("Specialist service", "स्पेशलिस्ट सर्विस")}
              <select value={other} onChange={(e) => setOther(+e.target.value)}>
                {specialties.slice(2).map((option, i) => (
                  <option key={option.trade} value={i + 2}>
                    {t(...option.title)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tab === 0 ? (
            <HomeFields
              t={t}
              h={home}
              c={h}
              rates={rates}
              update={(p) => setHome({ ...home, ...p })}
            />
          ) : (
            <TradeFields
              key={s.trade}
              t={t}
              s={s}
              c={c}
              rows={rows}
              update={(e) => setBaskets({ ...baskets, [s.trade]: e })}
            />
          )}
        </section>
        <aside className="es-result" ref={result} tabIndex={-1}>
          <section className="es-total">
            <Elevation />
            <span>{t("Estimated budget", "अनुमानित बजट")}</span>
            <strong aria-live="polite" aria-atomic="true">
              {valid ? money(total) : "—"}
            </strong>
            <p>{noQuote(t)}</p>
          </section>
          <div className="es-summary">
            {valid ? (
              <>
                {tab === 0 ? (
                  <>
                    {h.build && (
                      <div className="es-part">
                        <div className="es-row">
                          <b>{t("Construction", "निर्माण")}</b>
                          <b>{money(h.construction)}</b>
                        </div>
                        <small>
                          {numberText(h.area)} {sqft} × {money(h.rate)}
                        </small>
                      </div>
                    )}
                    {h.fit && (
                      <div className="es-part">
                        <div className="es-row">
                          <b>{t("Interiors", "इंटीरियर")}</b>
                          <b>{money(h.inside)}</b>
                        </div>
                        <small>
                          {home.beds} BHK · {numberText(h.carpet)} {sqft}{" "}
                          {t("carpet area", "कारपेट एरिया")}
                          {h.build && !home.carpet && " (80%)"}
                        </small>
                      </div>
                    )}
                  </>
                ) : (
                  c.lines.map((l, i) => (
                    <div key={i} className="es-part">
                      <div className="es-row">
                        <b>{t(...l.item.name)}</b>
                        <b>{money(l.subtotal)}</b>
                      </div>
                      <small>
                        {l.finish.label[0] !== l.item.name[0] && (
                          <>{t(...l.finish.label)} · </>
                        )}
                        {numberText(l.size)} {t(...l.unit)} × {money(l.rate)}
                      </small>
                    </div>
                  ))
                )}
                <small>
                  {t(
                    "Before tax. Final quote after site measurements and material selection.",
                    "टैक्स अलग है। साइट की माप और मटेरियल तय होने पर अंतिम कोटेशन मिलेगा।",
                  )}
                </small>
                <button
                  className="btn gold"
                  onClick={() =>
                    start(tab ? tradeSeed(s, c) : homeSeed(home, h))
                  }
                >
                  {tab
                    ? t("Request a contractor", "कॉन्ट्रैक्टर की रिक्वेस्ट करें")
                    : t("Start a project", "प्रोजेक्ट शुरू करें")}
                  <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <small>
                {tab
                  ? t(
                      "Enter each measurement to see the total.",
                      "कुल खर्च देखने के लिए हर माप भरें।",
                    )
                  : t(
                      "Check the area and selected items to see your estimate.",
                      "अनुमान के लिए एरिया और चुने हुए आइटम जाँचें।",
                    )}
              </small>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
