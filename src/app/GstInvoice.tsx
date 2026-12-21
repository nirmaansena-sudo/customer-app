"use client";
import { nsText, nsCode } from "./nsCode";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Printer, X } from "lucide-react";
import type { Invoice } from "./gst";
import "./gst-invoice.css";

type Props = { invoice: Invoice; t: (en: string, hi: string) => string };

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const money = (value: number) => currency.format(value);

function DocumentSheet({ invoice: bill, t }: Props) {
  const { seller, buyer, interstate } = bill;
  const localTax = bill.ut ? "UTGST" : "SGST";
  const issued = new Date(bill.issued).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const localLabels = [
    t("Product and HSN", "प्रोडक्ट और HSN"),
    t("Quantity", "मात्रा"),
    t("Unit price incl. GST", "GST सहित दर"),
    t("Taxable value", "कर योग्य मूल्य"),
    t("GST rate and tax", "GST दर और टैक्स"),
    t("Total", "कुल"),
  ];
  return (
    <article className="gi-sheet">
      <header className="gi-head">
        <img src="/logo.webp" alt="Nirmaan Sena" width={78} />
        <div>
          <h2>{t("Tax invoice", "टैक्स इनवॉइस")}</h2>
          <b>{bill.number}</b>
        </div>
      </header>
      <dl className="gi-meta">
        <div>
          <dt>{t("Invoice date", "बिल की तारीख़")}</dt>
          <dd>{issued}</dd>
        </div>
        <div>
          <dt>{t("Order", "ऑर्डर")}</dt>
          <dd>{bill.record}</dd>
        </div>
        <div>
          <dt>{t("Place of supply", "आपूर्ति का स्थान")}</dt>
          <dd>
            {bill.stateName} ({bill.state})
          </dd>
        </div>
        <div>
          <dt>{t("Reverse charge", "रिवर्स चार्ज")}</dt>
          <dd>{t("No", "नहीं")}</dd>
        </div>
      </dl>
      <section className="gi-parties">
        <div>
          <h3>{t("Supplier", "विक्रेता")}</h3>
          <b>{seller.name}</b>
          <p>{seller.address}</p>
          <p>GSTIN {seller.gstin}</p>
          <p>
            {t("State code", "राज्य कोड")} {seller.gstin.slice(0, 2)}
          </p>
        </div>
        <div>
          <h3>{t("Bill and ship to", "खरीदार और डिलीवरी का पता")}</h3>
          <b>{buyer.name}</b>
          <p>{buyer.address}</p>
          <p>
            {bill.stateName} ({bill.state})
          </p>
          {buyer.gstin && <p>GSTIN {buyer.gstin}</p>}
        </div>
      </section>
      <table className="gi-items" aria-label={t("Invoice items", "बिल के आइटम")}>
        <thead>
          <tr>
            {localLabels.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((row, i) => (
            <tr key={i}>
              <th scope="row">
                <b>{nsText(row.name)}</b>
                <span>{nsCode(row.sku)}</span>
                <span>HSN {row.hsn}</span>
              </th>
              <td data-label={localLabels[1]}>
                <span>
                  {row.qty} {row.unit}
                </span>
              </td>
              <td data-label={localLabels[2]}>{money(row.price)}</td>
              <td data-label={localLabels[3]}>{money(row.taxable)}</td>
              <td data-label={localLabels[4]}>
                <div>
                  {interstate ? (
                    <span>
                      IGST {row.rate}% · {money(row.igst)}
                    </span>
                  ) : (
                    <>
                      <span>
                        CGST {row.rate / 2}% · {money(row.cgst)}
                      </span>
                      <span>
                        {localTax} {row.rate / 2}% · {money(row.sgst)}
                      </span>
                    </>
                  )}
                </div>
              </td>
              <td data-label={localLabels[5]}>
                <b>{money(row.total)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="gi-summary">
        <dl>
          <div>
            <dt>{t("Taxable value", "कर योग्य मूल्य")}</dt>
            <dd>{money(bill.taxable)}</dd>
          </div>
          {interstate ? (
            <div>
              <dt>IGST</dt>
              <dd>{money(bill.igst)}</dd>
            </div>
          ) : (
            <>
              <div>
                <dt>CGST</dt>
                <dd>{money(bill.cgst)}</dd>
              </div>
              <div>
                <dt>{localTax}</dt>
                <dd>{money(bill.sgst)}</dd>
              </div>
            </>
          )}
          <div>
            <dt>
              {bill.transport
                ? t("Goods incl. GST", "GST सहित सामान")
                : t("Total paid", "कुल भुगतान")}
            </dt>
            <dd>{money(bill.total)}</dd>
          </div>
          {!!bill.transport && (
            <>
              <div>
                <dt>{t("Transport (separate)", "ट्रांसपोर्ट (अलग)")}</dt>
                <dd>{money(bill.transport)}</dd>
              </div>
              <div>
                <dt>{t("Total paid", "कुल भुगतान")}</dt>
                <dd>{money(bill.total + bill.transport)}</dd>
              </div>
            </>
          )}
        </dl>
        <footer>
          <p>
            {t("For ", "")}
            {seller.name}
            {t("", " की ओर से")}
          </p>
          <div>
            {seller.signatory && <b>{seller.signatory}</b>}
            <p>{t("Authorised signatory", "अधिकृत हस्ताक्षरकर्ता")}</p>
          </div>
        </footer>
      </div>
    </article>
  );
}

function InvoiceDialog({ invoice, t, close }: Props & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return createPortal(
    <>
      <dialog
        className="gi-modal"
        aria-label={t("GST invoice", "GST बिल")}
        ref={ref}
        onClose={close}
      >
        <div className="gi-tools">
          <button type="button" className="mini" onClick={() => window.print()}>
            <Printer size={17} />
            {t("Print or save PDF", "प्रिंट या PDF सेव करें")}
          </button>
          <button
            type="button"
            aria-label={t("Close", "बंद करें")}
            onClick={() => ref.current?.close()}
          >
            <X size={22} />
          </button>
        </div>
        <DocumentSheet invoice={invoice} t={t} />
        <p className="gi-note">
          {t(
            "If required, IRN registration and signing are handled separately.",
            "ज़रूरत होने पर IRN पंजीकरण और हस्ताक्षर अलग से किए जाते हैं।",
          )}
        </p>
      </dialog>
      {/* A separate in-flow copy avoids modal height limits when printing long orders. */}
      <div className="gi-print" aria-hidden="true">
        <DocumentSheet invoice={invoice} t={t} />
      </div>
    </>,
    document.body,
  );
}

export default function GstInvoice({ invoice, t }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mini gi-open"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <FileText size={18} />
        {t("GST invoice", "GST बिल")}
      </button>
      {open && (
        <InvoiceDialog invoice={invoice} t={t} close={() => setOpen(false)} />
      )}
    </>
  );
}
