'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { BadgeCheck, LoaderCircle, Mail, Phone, X } from 'lucide-react';
import { TERMS_VERSION } from './terms';

type Translator = (en: string, hi: string) => string;

export function TermsLink({ t }: { t: Translator }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button
        type="button"
        className="ac-link ac-read-terms"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        {t('Read terms and conditions', 'नियम और शर्तें पढ़ें')}
      </button>
      <dialog ref={dialog} className="ac-terms" aria-labelledby={titleId}>
        <div className="ac-terms-head">
          <h2 id={titleId}>{t('Terms and conditions', 'नियम और शर्तें')}</h2>
          <button type="button" aria-label={t('Close', 'बंद करें')} onClick={() => dialog.current?.close()}>
            <X size={21} />
          </button>
        </div>
        <div className="ac-terms-body ac-stack" tabIndex={0}>
          <p>
            <strong>{t('Your account', 'आपका अकाउंट')}</strong>
            {t(
              'Use your own mobile number and email. Keep your password and OTP private. Enter an OTP only on the verification screen.',
              'अपना मोबाइल नंबर और ईमेल दें। पासवर्ड और OTP किसी से साझा न करें। OTP सिर्फ़ वेरिफ़िकेशन स्क्रीन पर डालें।',
            )}
          </p>
          <p>
            <strong>{t('Photos and documents', 'फ़ोटो और दस्तावेज़')}</strong>
            {t(
              'Only upload files you have permission to share. The Nirmaan Sena team can see the messages and files you send in order and project chats.',
              'सिर्फ़ वही फ़ाइलें अपलोड करें जिन्हें साझा करने की अनुमति आपके पास है। ऑर्डर और प्रोजेक्ट की चैट में भेजे गए मैसेज और फ़ाइलें निर्माण सेना की टीम देख सकती है।',
            )}
          </p>
          <p>
            <strong>{t('Nirmaan Buddy', 'निर्माण बडी')}</strong>
            {t(
              'Buddy uses your own records for account questions. When online AI is enabled, general questions go to OpenAI. The ChatGPT button shares only the selected question. Leave out personal details and confirm important decisions with the team.',
              'अकाउंट से जुड़े सवालों में बडी आपके रिकॉर्ड का इस्तेमाल करता है। ऑनलाइन AI चालू होने पर सामान्य सवाल OpenAI को जाते हैं। ChatGPT का बटन दबाने पर सिर्फ़ चुना हुआ सवाल साझा होता है। निजी जानकारी न लिखें और ज़रूरी फ़ैसलों की पुष्टि टीम से करें।',
            )}
          </p>
          <p>
            <strong>{t('Site visits', 'साइट विज़िट')}</strong>
            {t(
              'The site visit fee shown before booking includes GST. Once you sign the project agreement, the paid visit fee is credited towards your next payment for that project.',
              'बुकिंग के समय दिखाई गई साइट विज़िट फ़ीस में GST शामिल है। एग्रीमेंट होने पर चुकाई गई विज़िट फ़ीस उसी प्रोजेक्ट के अगले भुगतान में एडजस्ट होगी।',
            )}
          </p>
          <p>
            <strong>{t('Estimates and approvals', 'अनुमान और मंज़ूरी')}</strong>
            {t(
              'The cost estimator gives an approximate price. Review the detailed quotation and agreement separately before approving them. The displayed fee for 3D design includes three approval rounds.',
              'लागत का अनुमान सिर्फ़ शुरुआती बजट बताता है। विस्तृत कोटेशन और एग्रीमेंट को अलग से पढ़कर ही मंज़ूरी दें। 3D डिज़ाइन की दिखाई गई फ़ीस में मंज़ूरी के तीन राउंड शामिल हैं।',
            )}
          </p>
          <p className="ac-hint">
            {t('Version', 'संस्करण')} {TERMS_VERSION}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => dialog.current?.close()}>
          {t('Close', 'बंद करें')}
        </button>
      </dialog>
    </>
  );
}

export function TermsCheck({ t, busy }: { t: Translator; busy: boolean }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="ac-agreement">
      <label className="ac-check">
        <input
          type="checkbox"
          name="termsVersion"
          value={TERMS_VERSION}
          required
          autoComplete="off"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          disabled={busy}
        />
        {t('I agree to the terms and conditions.', 'मैं नियम और शर्तों से सहमत हूँ।')}
      </label>
      <TermsLink t={t} />
    </div>
  );
}

export function ContactStatus({ t, verified }: { t: Translator; verified: boolean }) {
  return (
    <span className="ac-contact-status" data-verified={verified}>
      {verified && <BadgeCheck aria-hidden size={14} />}
      {verified ? t('Verified', 'सत्यापित') : t('Unverified', 'सत्यापन बाकी')}
    </span>
  );
}

type Pending = {
  terms: boolean;
  channel: 'phone' | 'email' | null;
  sent: boolean;
  resendSeconds: number;
};

export function Verification({
  t,
  pending,
  user,
  busy,
  run,
}: {
  t: Translator;
  pending: Pending;
  user: { phone: string; email: string };
  busy: boolean;
  run: (action: string, payload: unknown) => Promise<boolean>;
}) {
  const { terms, channel, sent, resendSeconds } = pending;
  const [seconds, setSeconds] = useState(resendSeconds);
  const [code, setCode] = useState('');
  const [sendCount, setSendCount] = useState(0);
  const phone = channel === 'phone';
  useEffect(() => {
    setSeconds(resendSeconds);
    if (!resendSeconds) return;
    const end = Date.now() + resendSeconds * 1000;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds, sendCount]);
  const send = async () => {
    if (seconds > 0 || busy) return;
    if (await run('sendOtp', { channel })) {
      setCode('');
      setSendCount((count) => count + 1);
    }
  };
  return (
    <>
      <h1 aria-live="polite">
        {terms
          ? t('Review the terms', 'नियम और शर्तें देखें')
          : phone
            ? t('Verify your mobile number', 'मोबाइल नंबर सत्यापित करें')
            : t('Verify your email', 'ईमेल सत्यापित करें')}
      </h1>
      {terms ? (
        <form
          className="ac-stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (new FormData(event.currentTarget).get('termsVersion') === TERMS_VERSION)
              void run('acceptTerms', { termsVersion: TERMS_VERSION });
          }}
        >
          <TermsCheck t={t} busy={busy} />
          <button type="submit" className="btn ac-submit" disabled={busy}>
            {t('Continue', 'आगे बढ़ें')}
          </button>
        </form>
      ) : (
        channel && (
          <div className="ac-stack">
            <div aria-live="polite">
              <p>
                {sent
                  ? t('Enter the OTP sent to', 'इस पर भेजा गया OTP डालें')
                  : phone
                    ? t('Send an OTP by SMS to', 'इस मोबाइल नंबर पर SMS से OTP भेजें')
                    : t('Send an OTP by email to', 'इस ईमेल पर OTP भेजें')}
              </p>
              <strong className="ac-otp-destination">
                {phone ? <Phone size={16} /> : <Mail size={16} />}
                {phone ? user.phone : user.email}
              </strong>
            </div>
            {sent && (
              <form
                className="ac-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!busy && /^[0-9]{4,10}$/.test(code)) void run('checkOtp', { channel, code });
                }}
              >
                <label className="ac-field">
                  {t('One-time password (OTP)', 'वन टाइम पासवर्ड (OTP)')}
                  <input
                    className="ac-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{4,10}"
                    minLength={4}
                    maxLength={10}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))}
                    required
                    disabled={busy}
                  />
                </label>
                <button type="submit" className="btn ac-submit" disabled={busy || code.length < 4}>
                  {busy && <LoaderCircle size={18} className="ac-spin" />}
                  {t('Verify OTP', 'OTP सत्यापित करें')}
                </button>
              </form>
            )}
            <button
              type="button"
              className={sent ? 'ac-link ac-wide' : 'btn ac-submit'}
              disabled={busy || seconds > 0}
              onClick={send}
            >
              {seconds > 0
                ? t(`Resend OTP in ${seconds}s`, `${seconds} सेकंड बाद दोबारा OTP भेजें`)
                : sent
                  ? t('Resend OTP', 'दोबारा OTP भेजें')
                  : t('Send OTP', 'OTP भेजें')}
            </button>
            <p className="ac-hint">
              {t('Keep your OTP private, even from our team.', 'हमारी टीम सहित किसी को भी OTP न बताएँ।')}
            </p>
          </div>
        )
      )}
    </>
  );
}
