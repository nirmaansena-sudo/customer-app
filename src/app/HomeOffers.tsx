"use client";

import {
  useRef,
  useState,
  type FormEvent,
  type MouseEventHandler,
  type ReactEventHandler,
} from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Send } from "lucide-react";
import type { Promotion } from "./promotions";
import "./home-offers.css";

type T = (en: string, hi: string) => string;
type Address = {
  id: string;
  label: string;
  line: string;
  city: string;
  permanent?: boolean;
};
type UI = {
  t: T;
  promotions?: Promotion[];
  user?: { addresses?: Address[] };
  busy?: boolean;
  create: (request: {
    kind: "help";
    title: string;
    addressId?: string;
    details: { offer: string; title: string; notes: string; reference: string };
  }) => Promise<boolean>;
};

type PosterProps = {
  promotion: Pick<Promotion, "title" | "description" | "offer" | "image">;
  t: T;
  onEnquire?: MouseEventHandler<HTMLButtonElement>;
  expanded?: boolean;
  onLoad?: ReactEventHandler<HTMLImageElement>;
  onError?: ReactEventHandler<HTMLImageElement>;
};

// The admin preview uses this same layout, without a live enquiry action.
export function OfferPoster({
  promotion: { title, description, offer, image },
  t,
  onEnquire,
  expanded,
  onLoad,
  onError,
}: PosterProps) {
  const [failed, setFailed] = useState("");
  const showImage = !!image && image !== failed;
  return (
    <article className="ns-offer">
      <div className="ns-offer-layout">
        {showImage && (
          <div className="ns-offer-photo">
            {/* A local uploaded poster or a browser blob URL in the admin preview. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={image}
              src={image}
              alt={title}
              onLoad={onLoad}
              onError={(event) => {
                setFailed(image);
                onError?.(event);
              }}
            />
          </div>
        )}
        <div className="ns-offer-copy">
          <span>{t("Special offer", "खास ऑफ़र")}</span>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
          {offer && <strong>{offer}</strong>}
          <button
            type="button"
            className="btn gold"
            onClick={onEnquire}
            aria-expanded={expanded}
            disabled={!onEnquire}
          >
            {t("Enquire now", "जानकारी लें")}
            <ArrowRight size={18} aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}

function Enquiry({
  ui,
  item,
  close,
}: {
  ui: UI;
  item: Promotion;
  close: () => void;
}) {
  const { t } = ui;
  const addresses = ui.user?.addresses || [];
  const primary = addresses.find((a) => a.permanent) || addresses[0];
  const [service, setService] = useState(item.title);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const busy = ui.busy || sending;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !service.trim()) return;
    const data = new FormData(event.currentTarget);
    setError(false);
    setSending(true);
    try {
      const ok = await ui.create({
        kind: "help",
        title: [t("Offer enquiry", "ऑफ़र की जानकारी"), service.trim()]
          .join(" · ")
          .slice(0, 180),
        addressId: String(data.get("address") || "") || undefined,
        details: {
          offer: item.offer,
          title: item.title,
          notes: String(data.get("notes") || "").trim(),
          reference: item.id,
        },
      });
      if (ok) close();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  }
  return (
    <form
      className="ns-offer-form card"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (!busy && event.key === "Escape") close();
      }}
    >
      <h3>{t("Ask Nirmaan Sena", "निर्माण सेना से पूछें")}</h3>
      <label className="field">
        {t("Product or service", "प्रोडक्ट या सेवा")}
        <input
          autoFocus
          required
          maxLength={120}
          value={service}
          onChange={(e) => setService(e.target.value)}
        />
      </label>
      {addresses.length > 0 && (
        <label className="field">
          {t("Site address (optional)", "साइट का पता (वैकल्पिक)")}
          <select name="address" defaultValue={primary?.id}>
            <option value="">{t("Skip address", "पता शामिल न करें")}</option>
            {addresses.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} · {a.line}, {a.city}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        {t("Your question (optional)", "आपका सवाल (वैकल्पिक)")}
        <textarea name="notes" maxLength={1200} rows={2} />
      </label>
      {error && (
        <p role="alert">
          {t(
            "Could not send your enquiry. Please try again.",
            "सवाल नहीं भेज सके। कृपया फिर कोशिश करें।",
          )}
        </p>
      )}
      <div>
        <button type="button" className="btn alt" onClick={close} disabled={busy}>
          {t("Cancel", "रद्द करें")}
        </button>
        <button className="btn" type="submit" disabled={busy || !service.trim()}>
          <Send size={17} aria-hidden />
          {sending ? t("Sending…", "भेज रहे हैं…") : t("Send enquiry", "सवाल भेजें")}
        </button>
      </div>
    </form>
  );
}

export default function HomeOffers({ ui }: { ui: UI }) {
  const { t } = ui;
  const offers = (ui.promotions || []).filter((p) => p.active);
  const [selected, select] = useState("");
  const [editing, edit] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  if (!offers.length) return null;

  const index = Math.max(0, offers.findIndex((p) => p.id === selected));
  const current = offers[index];
  const version = current.id + "/" + current.revision;
  const expanded = editing === version;
  const move = (by: number) =>
    select(offers[(index + by + offers.length) % offers.length].id);
  function close() {
    edit("");
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <section className="ns-home-offers" aria-label={t("Offers", "ऑफ़र")}>
      {offers.length > 1 && (
        <div className="ns-offer-nav">
          <button
            type="button"
            aria-label={t("Previous offer", "पिछला ऑफ़र")}
            onClick={() => move(-1)}
            disabled={expanded}
          >
            <ChevronLeft size={19} />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {offers.length}
          </span>
          <button
            type="button"
            aria-label={t("Next offer", "अगला ऑफ़र")}
            onClick={() => move(1)}
            disabled={expanded}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      )}
      <OfferPoster
        promotion={current}
        t={t}
        expanded={expanded}
        onEnquire={(event) => {
          trigger.current = event.currentTarget;
          if (expanded) return close();
          select(current.id);
          edit(version);
        }}
      />
      {expanded && <Enquiry ui={ui} item={current} close={close} />}
    </section>
  );
}
