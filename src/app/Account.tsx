'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  BadgeCheck,
  Building2,
  CircleHelp,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  MapPinned,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ContactStatus, TermsCheck, TermsLink, Verification } from './Verification';
import { TERMS_VERSION } from './terms';

type Translator = (en: string, hi: string) => string;
type Address = {
  id?: string;
  label: string;
  line: string;
  city: string;
  pin: string;
  permanent: boolean;
};
type User = {
  id: string;
  name: string;
  phone: string;
  email: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  gst?: string;
  referral?: string | null;
  bank?: { holder: string; last4: string; ifsc: string };
  addresses: Address[];
};
type API = {
  t: Translator;
  lang: string;
  toggleLang: () => void;
  go: (page: string, id?: string) => void;
  mutate: (action: string, payload: unknown) => Promise<boolean>;
  toast: (x: string) => void;
  user: User;
  page: string;
  id?: string;
};
type Props = { ui: API };
const gstPattern = '[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]';
const phonePattern = '[6-9][0-9]{9}';

function capture(form: HTMLFormElement) {
  return Object.fromEntries(
    [...new FormData(form)].map(([k, v]) => [k, k.toLowerCase().includes('password') ? String(v) : String(v).trim()]),
  ) as Record<string, string>;
}

function useSubmit(ui: API) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (action: string, payload: unknown) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      return await ui.mutate(action, payload);
    } catch {
      ui.toast(ui.t("Couldn't save. Check your connection and try again.", 'सेव नहीं हुआ। इंटरनेट जाँचकर फिर कोशिश करें।'));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
function Save({
  busy,
  children,
  disabled,
  danger,
}: {
  busy: boolean;
  children: ReactNode;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="submit"
      className={'btn ac-submit' + (danger ? ' ac-danger' : '')}
      disabled={busy || disabled}
      aria-busy={busy}
    >
      {busy && <LoaderCircle size={18} className="ac-spin" />}
      {children}
    </button>
  );
}
function Secret({
  t,
  label,
  name = 'password',
  fresh = false,
  value,
}: {
  t: Translator;
  label: string;
  name?: string;
  fresh?: boolean;
  value?: string;
}) {
  const [show, set] = useState(false);
  const id = 'ac-' + name;
  return (
    <div className="ac-field">
      <label htmlFor={id}>{label}</label>
      <div className="ac-input">
        <LockKeyhole aria-hidden size={17} />
        <input
          id={id}
          name={name}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          type={show ? 'text' : 'password'}
          placeholder={fresh ? t('At least 10 characters', 'कम से कम 10 अक्षर') : t('Enter password', 'पासवर्ड लिखें')}
          required
          minLength={fresh ? 10 : 1}
          maxLength={128}
          defaultValue={value}
        />
        <button
          type="button"
          aria-label={show ? t('Hide password', 'पासवर्ड छिपाएँ') : t('Show password', 'पासवर्ड दिखाएँ')}
          onClick={() => set((x) => !x)}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

function AddressForm({
  ui,
  initial,
  busy,
  save,
  create = false,
  onCancel,
}: {
  ui: API;
  initial?: Address;
  busy: boolean;
  save: (a: Address, referral?: string) => Promise<void>;
  create?: boolean;
  onCancel: () => void;
}) {
  const { t } = ui;
  const [err, error] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = capture(e.currentTarget);
    if (create && data.termsVersion !== TERMS_VERSION) return;
    if (data.line.length < 3 || data.city.length < 2 || !data.label)
      return error(t('Please enter a valid address and city.', 'सही पता और शहर भरें।'));
    error('');
    const referral = create ? data.referral?.toUpperCase() : undefined;
    if (referral && !/^NSR-[A-Z0-9][A-Z0-9_-]{2,31}$/.test(referral))
      return error(t('Check the referral code or leave it blank.', 'रेफ़रल कोड जाँचें या खाली छोड़ दें।'));
    await save(
      {
        ...(initial?.id ? { id: initial.id } : {}),
        label: data.label,
        line: data.line,
        city: data.city,
        pin: data.pin,
        permanent: data.permanent === 'on',
      },
      referral,
    );
  };
  return (
    <form className="ac-stack" onSubmit={submit}>
      <label className="ac-field">
        {t('Address label', 'पते का नाम')}
        <input name="label" required defaultValue={initial?.label || t('Home', 'घर')} maxLength={40} />
      </label>
      <label className="ac-field">
        {t('House or flat, street and locality', 'मकान या फ़्लैट, गली और इलाका')}
        <input
          name="line"
          placeholder={t('e.g. 24, Park Road, Vaishali Nagar', 'जैसे 24, पार्क रोड, वैशाली नगर')}
          autoComplete="street-address"
          required
          minLength={3}
          maxLength={220}
          defaultValue={initial?.line}
        />
      </label>
      <div className="ac-pair">
        <label className="ac-field">
          {t('City', 'शहर')}
          <input
            name="city"
            autoComplete="address-level2"
            required
            minLength={2}
            defaultValue={initial?.city}
            maxLength={70}
          />
        </label>
        <label className="ac-field">
          {t('Postal PIN code', 'डाक पिन कोड')}
          <input
            name="pin"
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            placeholder={t('6 digits', '6 अंक')}
            autoComplete="postal-code"
            required
            maxLength={6}
            defaultValue={initial?.pin}
          />
        </label>
      </div>
      <label className="ac-check">
        <input name="permanent" type="checkbox" defaultChecked={initial?.permanent ?? create} />
        {t('Use as permanent address', 'इसे स्थायी पता बनाएँ')}
      </label>
      {create && (
        <label className="ac-field">
          {t('Have a referral code? (Optional)', 'रेफ़रल कोड है? (वैकल्पिक)')}
          <span className="ac-input">
            <UsersRound size={17} />
            <input
              name="referral"
              placeholder={t('e.g. NSR-NS101', 'जैसे NSR-NS101')}
              maxLength={36}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onInput={(e) => {
                e.currentTarget.value = e.currentTarget.value.toUpperCase();
              }}
            />
          </span>
        </label>
      )}
      {create && <TermsCheck t={t} busy={busy} />}
      <Save busy={busy}>{create ? t('Create account', 'अकाउंट बनाएँ') : t('Save address', 'पता सेव करें')}</Save>
      {err && (
        <p className="ac-error" role="alert">
          {err}
        </p>
      )}
      <button type="button" className="ac-link ac-wide" disabled={busy} onClick={onCancel}>
        {create ? t('Back to personal details', 'निजी जानकारी पर वापस जाएँ') : t('Cancel', 'रद्द करें')}
      </button>
    </form>
  );
}

function AuthCover({ ui }: Props) {
  const { t } = ui;
  return (
    <aside className="ac-cover">
      <img className="ac-room" src="/interior.webp" alt="" />
      <div className="ac-identity">
        <img className="ac-logo" src="/logo.webp" alt="Nirmaan Sena" />
        <div>
          <p>{t('Neev Se Nirman Tak', 'नींव से निर्माण तक')}</p>
          <span>{t('Hamari Sena, Nirmaan Sena', 'हमारी सेना, निर्माण सेना')}</span>
        </div>
      </div>
      <button type="button" className="ac-lang" onClick={ui.toggleLang}>
        <Globe2 size={16} />
        {ui.lang === 'hi' ? 'EN' : 'हिंदी'}
      </button>
    </aside>
  );
}

export function VerificationGate({ ui }: { ui: any }) {
  const { t, pending, user } = ui;
  const { run, busy } = useSubmit(ui);
  return (
    <div className="ns-account is-auth">
      <div className="ac-auth">
        <AuthCover ui={ui} />
        <main className="ac-formpane">
          <div className="ac-inner">
            <div className="ac-overline">{t('Client portal', 'क्लाइंट पोर्टल')}</div>
            <Verification
              key={user.id + (pending.terms ? 'terms' : pending.channel)}
              t={t}
              pending={pending}
              user={user}
              busy={busy}
              run={run}
            />
            <button className="ac-link ac-verify-logout" type="button" disabled={busy} onClick={() => run('logout', {})}>
              <LogOut size={16} />
              {t('Sign out', 'साइन आउट')}
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}

function Auth({ ui }: Props) {
  const { t } = ui,
    { run, busy } = useSubmit(ui);
  const [mode, setMode] = useState<'login' | 'register' | 'address'>('register');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [gst, setGst] = useState(false);
  const login = mode === 'login';
  const change = (next: 'login' | 'register') => {
    setDraft({});
    setGst(false);
    setMode(next);
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = capture(e.currentTarget);
    if (login) {
      await run('login', { identifier: d.identifier, password: d.password });
      return;
    }
    if (d.name.length < 2) return ui.toast(t('Enter your full name.', 'अपना पूरा नाम भरें।'));
    setDraft({ ...d, gst: (d.gst || '').toUpperCase() });
    setMode('address');
  };
  return (
    <div className="ac-auth">
      <AuthCover ui={ui} />
      <main className="ac-formpane">
        <div className="ac-inner">
          <div className="ac-overline">
            {t('Client portal', 'क्लाइंट पोर्टल')}
            {!login && <span>{mode === 'address' ? '02' : '01'} / 02</span>}
          </div>
          <h1>
            {login
              ? t('Welcome back', 'फिर से स्वागत है')
              : mode === 'address'
                ? t('Enter your address', 'अपना पता भरें')
                : t('Create your account', 'अपना अकाउंट बनाएँ')}
          </h1>
          {mode !== 'address' && (
            <div className="ac-switch">
              <button type="button" aria-pressed={!login} onClick={() => !busy && login && change('register')}>
                {t('Create account', 'नया अकाउंट')}
              </button>
              <button type="button" aria-pressed={login} onClick={() => !busy && !login && change('login')}>
                {t('Sign in', 'लॉगिन')}
              </button>
            </div>
          )}
          {mode === 'address' ? (
            <AddressForm
              ui={ui}
              create
              busy={busy}
              onCancel={() => setMode('register')}
              save={async (address, referral) => {
                if (await run('register', { ...draft, address, referral, termsVersion: TERMS_VERSION })) setDraft({});
              }}
            />
          ) : (
            <form key={mode} className="ac-stack" onSubmit={submit}>
              {login ? (
                <label className="ac-field">
                  {t('Mobile number or email', 'मोबाइल नंबर या ईमेल')}
                  <span className="ac-input">
                    <UserRound size={17} />
                    <input autoComplete="username" name="identifier" autoCapitalize="none" required maxLength={180} />
                  </span>
                </label>
              ) : (
                <>
                  <label className="ac-field">
                    {t('Full name', 'पूरा नाम')}
                    <span className="ac-input">
                      <UserRound size={17} />
                      <input
                        autoComplete="name"
                        name="name"
                        required
                        minLength={2}
                        maxLength={80}
                        defaultValue={draft.name}
                        placeholder={t('Your full name', 'अपना नाम लिखें')}
                      />
                    </span>
                  </label>
                  <label className="ac-field">
                    {t('Mobile number', 'मोबाइल नंबर')}
                    <span className="ac-input">
                      <Phone size={17} />
                      <span>+91</span>
                      <input
                        autoComplete="tel-national"
                        name="phone"
                        type="tel"
                        inputMode="numeric"
                        pattern={phonePattern}
                        maxLength={10}
                        defaultValue={draft.phone}
                        required
                        placeholder={t('10-digit number', '10 अंकों का नंबर')}
                      />
                    </span>
                  </label>
                  <label className="ac-field">
                    {t('Email address', 'ईमेल आईडी')}
                    <span className="ac-input">
                      <Mail size={17} />
                      <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        required
                        maxLength={180}
                        autoCapitalize="none"
                        defaultValue={draft.email}
                        placeholder="name@example.com"
                      />
                    </span>
                  </label>
                </>
              )}
              <Secret
                t={t}
                label={login ? t('Password', 'पासवर्ड') : t('Create password', 'पासवर्ड बनाएँ')}
                fresh={!login}
                value={draft.password}
              />
              {!login && (
                <div>
                  <button type="button" className="ac-link" aria-expanded={gst} onClick={() => setGst(!gst)}>
                    {gst ? <X size={15} /> : <Plus size={15} />}
                    {gst ? t('Remove GSTIN', 'GSTIN हटाएँ') : t('Add GSTIN (optional)', 'GSTIN जोड़ें (वैकल्पिक)')}
                  </button>
                  {gst && (
                    <label className="ac-field" style={{ marginTop: 7 }}>
                      GSTIN
                      <input
                        name="gst"
                        defaultValue={draft.gst}
                        onInput={(e) => {
                          e.currentTarget.value = e.currentTarget.value.toUpperCase();
                        }}
                        pattern={gstPattern}
                        maxLength={15}
                        placeholder={t('15-character GSTIN', '15 अक्षरों का GSTIN')}
                      />
                    </label>
                  )}
                </div>
              )}
              <Save busy={busy}>{login ? t('Sign in', 'लॉगिन करें') : t('Continue to address', 'पता भरें')}</Save>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

function Menu({ ui }: Props) {
  const { t, user: u } = ui,
    { run, busy } = useSubmit(ui);
  const [confirm, setConfirm] = useState(false);
  const links: [string, string, LucideIcon][] = [
    ['activity', t('My activity', 'मेरी गतिविधियाँ'), Activity],
    ['money', t('My money', 'मेरा हिसाब'), Wallet],
    ['addresses', t('Permanent & other addresses', 'स्थायी और अन्य पते'), MapPinned],
    ['bank', t('Bank account', 'बैंक अकाउंट'), Landmark],
    ['password', t('Change password', 'पासवर्ड बदलें'), KeyRound],
    ['help', t('Help & support', 'मदद और सपोर्ट'), CircleHelp],
  ];
  return (
    <div className="ac-stack">
      <div className="ac-id">
        <div className="ac-row">
          <span>{t('Client ID', 'क्लाइंट आईडी')}</span>
          <b>{u.id}</b>
        </div>
        <h2>{u.name}</h2>
        <div>
          <Phone size={15} />
          +91 {u.phone}
          <ContactStatus t={t} verified={u.phoneVerified} />
        </div>
        <div>
          <Mail size={15} />
          {u.email}
          <ContactStatus t={t} verified={u.emailVerified} />
        </div>
        {u.referral && (
          <div style={{ overflowWrap: 'anywhere' }}>
            <UsersRound size={15} />
            {t('Referral code', 'रेफ़रल कोड')} · {u.referral}
          </div>
        )}
        {u.gst && (
          <div>
            <Building2 size={15} />
            {u.gst}
          </div>
        )}
      </div>
      <div className="ac-links card">
        {links.map(([page, label, Icon]) => (
          <button type="button" key={page} onClick={() => ui.go(page)}>
            <Icon size={19} />
            {label}
          </button>
        ))}
      </div>
      <TermsLink t={t} />
      {confirm ? (
        <div className="card ac-stack">
          <strong>{t('Sign out on this device?', 'इस डिवाइस से साइन आउट करें?')}</strong>
          <div className="ac-pair">
            <button className="btn alt" onClick={() => setConfirm(false)}>
              {t('Cancel', 'रद्द करें')}
            </button>
            <button className="btn" disabled={busy} onClick={() => run('logout', {})}>
              {t('Sign out', 'साइन आउट')}
            </button>
          </div>
        </div>
      ) : (
        <button className="btn alt" onClick={() => setConfirm(true)}>
          <LogOut size={17} />
          {t('Sign out', 'साइन आउट')}
        </button>
      )}
      <button className="ac-link ac-red ac-wide" onClick={() => ui.go('delete')}>
        <Trash2 size={16} />
        {t('Delete account', 'अकाउंट हटाएँ')}
      </button>
    </div>
  );
}

function Addresses({ ui }: Props) {
  const { user, t } = ui,
    { busy, run } = useSubmit(ui);
  const [current, choose] = useState<string | null>(null);
  const [ask, confirm] = useState<string | null>(null);
  const initial = user.addresses.find((a) => a.id === current);
  if (current !== null)
    return (
      <div className="card">
        <AddressForm
          ui={ui}
          initial={initial}
          busy={busy}
          save={async (address) => {
            if (await run('address', { address })) {
              choose(null);
              ui.toast(t('Address saved', 'पता सेव हो गया'));
            }
          }}
          onCancel={() => choose(null)}
        />
      </div>
    );
  return (
    <div className="ac-stack">
      {user.addresses.map((a) => (
        <article key={a.id} className="card ac-stack">
          <div className="ac-row">
            <b>
              <MapPin size={16} />
              {a.label}
            </b>
            {a.permanent && <span className="ac-tag">{t('Permanent', 'स्थायी')}</span>}
          </div>
          <p>
            {a.line}, {a.city} · {a.pin}
          </p>
          {ask === a.id ? (
            <>
              <strong>{t('Remove this address?', 'यह पता हटाएँ?')}</strong>
              <div className="ac-pair">
                <button className="btn alt" disabled={busy} onClick={() => confirm(null)}>
                  {t('Cancel', 'रद्द करें')}
                </button>
                <button
                  className="btn ac-danger"
                  disabled={busy}
                  onClick={async () => {
                    if (await run('removeAddress', { id: a.id })) confirm(null);
                  }}
                >
                  {t('Remove', 'हटाएँ')}
                </button>
              </div>
            </>
          ) : (
            <div className="ac-row">
              <button
                className="ac-link"
                onClick={() => {
                  confirm(null);
                  choose(a.id!);
                }}
              >
                <Pencil size={16} />
                {t('Edit address', 'पता बदलें')}
              </button>
              {user.addresses.length > 1 && (
                <button className="ac-link ac-red" onClick={() => confirm(a.id!)}>
                  <Trash2 size={16} />
                  {t('Remove', 'हटाएँ')}
                </button>
              )}
            </div>
          )}
        </article>
      ))}
      <button
        className="btn"
        onClick={() => {
          confirm(null);
          choose('');
        }}
      >
        <Plus size={18} />
        {t('Add another address', 'नया पता जोड़ें')}
      </button>
    </div>
  );
}

function PrivateSettings({ ui }: Props) {
  const { user, t, page } = ui,
    { run, busy } = useSubmit(ui);
  const [changeBank, change] = useState<'edit' | 'remove' | null>(null);
  const existing = user.bank,
    banking = page === 'bank',
    deleting = page === 'delete',
    remove = changeBank === 'remove';
  const [warn, setWarn] = useState('');
  const [consent, accept] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setWarn('');
    const d = capture(e.currentTarget);
    if (banking && !remove && d.account !== d.confirm)
      return setWarn(t('Account numbers do not match.', 'अकाउंट नंबर मेल नहीं खाते।'));
    if (page === 'password') {
      if (d.newPassword !== d.confirmPassword)
        return setWarn(t('New passwords do not match.', 'नए पासवर्ड मेल नहीं खाते।'));
      if (d.password === d.newPassword)
        return setWarn(t('Choose a different password.', 'पुराने पासवर्ड से अलग पासवर्ड चुनें।'));
    }
    if (deleting && !consent) return;
    const action = remove ? 'removeBank' : page;
    const payload =
      banking && !remove
        ? { holder: d.holder, account: d.account, ifsc: d.ifsc.toUpperCase(), password: d.password }
        : page === 'password'
          ? { password: d.password, newPassword: d.newPassword }
          : { password: d.password };
    if (await run(action, payload)) {
      if (deleting) return;
      ui.toast(
        remove
          ? t('Bank account removed', 'बैंक अकाउंट हटा दिया')
          : banking
            ? t('Bank details saved', 'बैंक की जानकारी सेव हो गई')
            : t('Password changed', 'पासवर्ड बदल गया'),
      );
      if (banking) change(null);
      else ui.go('account');
    }
  };
  return (
    <div className="ac-stack">
      {banking && existing && (
        <section className="card ac-stack">
          <div className="ac-row">
            <b>
              <Landmark size={17} />
              {existing.holder}
            </b>
            <BadgeCheck size={18} />
          </div>
          <h2>•••• {existing.last4}</h2>
          <p>IFSC · {existing.ifsc}</p>
          {!changeBank && (
            <div className="ac-row">
              <button
                className="ac-link"
                onClick={() => {
                  setWarn('');
                  change('edit');
                }}
              >
                <Pencil size={15} />
                {t('Replace account', 'बैंक अकाउंट बदलें')}
              </button>
              <button
                className="ac-link ac-red"
                onClick={() => {
                  setWarn('');
                  change('remove');
                }}
              >
                <Trash2 size={15} />
                {t('Remove', 'हटाएँ')}
              </button>
            </div>
          )}
        </section>
      )}
      {(!banking || !existing || changeBank) && (
        <form key={String(changeBank)} className="card ac-stack" onSubmit={submit}>
          {banking && !remove && (
            <>
              <p className="ac-hint">
                {t(
                  'For refunds. Never share an OTP, UPI PIN or online banking password.',
                  'रिफ़ंड के लिए। OTP, UPI पिन या बैंकिंग पासवर्ड कभी साझा न करें।',
                )}
              </p>
              <label className="ac-field">
                {t('Account holder name', 'खाताधारक का नाम')}
                <input name="holder" autoComplete="off" minLength={2} required maxLength={80} />
              </label>
              <label className="ac-field">
                {t('Account number', 'खाता नंबर')}
                <input
                  name="account"
                  autoComplete="off"
                  inputMode="numeric"
                  pattern="[0-9]{9,18}"
                  maxLength={18}
                  required
                />
              </label>
              <label className="ac-field">
                {t('Re-enter account number', 'खाता नंबर दोबारा भरें')}
                <input
                  name="confirm"
                  autoComplete="off"
                  inputMode="numeric"
                  pattern="[0-9]{9,18}"
                  maxLength={18}
                  required
                />
              </label>
              <label className="ac-field">
                IFSC
                <input
                  autoComplete="off"
                  name="ifsc"
                  pattern="[A-Z]{4}0[A-Z0-9]{6}"
                  maxLength={11}
                  onInput={(e) => {
                    e.currentTarget.value = e.currentTarget.value.toUpperCase();
                  }}
                  required
                />
              </label>
            </>
          )}
          {remove && <strong>{t('Remove this bank account?', 'यह बैंक अकाउंट हटाएँ?')}</strong>}
          {deleting && (
            <>
              <strong className="ac-red">{t('Permanent deletion', 'स्थायी रूप से हटाएँ')}</strong>
              <p>
                {t(
                  'You will lose access to this account, its projects and conversations. This cannot be undone.',
                  'इस अकाउंट, इसके प्रोजेक्ट और बातचीत का एक्सेस समाप्त हो जाएगा। यह कार्रवाई वापस नहीं ली जा सकती।',
                )}
              </p>
              <label className="ac-check">
                <input checked={consent} onChange={(e) => accept(e.currentTarget.checked)} required type="checkbox" />
                {t(
                  'I want to delete my Nirmaan Sena account permanently.',
                  'मैं अपना निर्माण सेना अकाउंट स्थायी रूप से हटाना चाहता हूँ।',
                )}
              </label>
            </>
          )}
          <Secret t={t} label={t('Current Nirmaan Sena password', 'मौजूदा निर्माण सेना पासवर्ड')} />
          {page === 'password' && (
            <>
              <Secret t={t} label={t('New password', 'नया पासवर्ड')} name="newPassword" fresh />
              <Secret t={t} label={t('Confirm new password', 'नया पासवर्ड दोबारा लिखें')} name="confirmPassword" fresh />
            </>
          )}
          {warn && (
            <p className="ac-error" role="alert">
              {warn}
            </p>
          )}
          <Save busy={busy} disabled={deleting && !consent} danger={deleting || remove}>
            {deleting
              ? t('Delete my account', 'मेरा अकाउंट हटाएँ')
              : remove
                ? t('Remove bank account', 'बैंक अकाउंट हटाएँ')
                : banking
                  ? t('Save bank details', 'बैंक की जानकारी सेव करें')
                  : t('Change password', 'पासवर्ड बदलें')}
          </Save>
          <button
            disabled={busy}
            type="button"
            className="ac-link ac-wide"
            onClick={() => (banking && existing ? change(null) : ui.go('account'))}
          >
            {t('Cancel', 'रद्द करें')}
          </button>
        </form>
      )}
    </div>
  );
}

export default function Account({ ui }: { ui: any }) {
  const { page, t } = ui as API;
  if (page === 'auth' || !ui.user)
    return (
      <div className="ns-account is-auth">
        <Auth ui={ui} />
      </div>
    );
  const titles: Record<string, string> = {
    account: t('My account', 'मेरा अकाउंट'),
    bank: t('Bank account', 'बैंक अकाउंट'),
    password: t('Change password', 'पासवर्ड बदलें'),
    delete: t('Delete account', 'अकाउंट हटाएँ'),
    addresses: t('Saved addresses', 'सेव किए हुए पते'),
  };
  return (
    <section key={page} className="ns-account ac-area">
      <h1>{titles[page]}</h1>
      {page === 'account' ? (
        <Menu ui={ui} />
      ) : page === 'addresses' ? (
        <Addresses ui={ui} />
      ) : (
        <PrivateSettings ui={ui} />
      )}
    </section>
  );
}
