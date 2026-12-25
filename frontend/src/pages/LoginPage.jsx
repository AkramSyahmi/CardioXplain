// UC-100 Register & Login (Figures 3.25, 3.26).
import { useState } from "react";
import { rich, t } from "../i18n.jsx";
import { flushSync } from "react-dom";
import { Link, Navigate, useNavigate } from "react-router";
import { homeFor, useAuth } from "../auth.jsx";
import FieldError from "../components/FieldError.jsx";
import Icon from "../components/Icon.jsx";
import LanguageMenu from "../components/LanguageMenu.jsx";
import LoginHeart from "../components/LoginHeart.jsx";
import logoLight from "../assets/logo-light.webp";
import logo from "../assets/logo-full.webp";
import { PRIVACY_VERSION } from "./PrivacyPage.jsx";
import "./LoginPage.css";

const EMPTY = { full_name: "", email: "", password: "", confirm: "", privacy: false };

// Dev-only one-click logins for testing. Accounts come from frontend/.env.local (never committed);
// import.meta.env.DEV is false in "npm run build", so this list is empty and removed from the real site.
const QUICK_LOGINS = import.meta.env.DEV
  ? [["Test user", import.meta.env.VITE_DEV_USER_EMAIL, import.meta.env.VITE_DEV_USER_PASSWORD],
    ["Test admin", import.meta.env.VITE_DEV_ADMIN_EMAIL, import.meta.env.VITE_DEV_ADMIN_PASSWORD]]
    .filter(([, email, password]) => email && password)
  : [];

/** Desktop: the parts of the form glide to their new places (LoginPage.css names them). Elsewhere it switches at once. */
function glide(update) {
  if (!document.startViewTransition || !window.matchMedia("(min-width: 1101px) and (prefers-reduced-motion: no-preference)").matches) {
    update();
    return;
  }
  // "ready" fails when a second click overtakes the first glide. That is fine: the newest one wins.
  document.startViewTransition(() => flushSync(update)).ready.catch(() => {});
}

/** What a screen reader reads after the label: the error (if any), then the help text (if any). */
function describedBy(fields, name, help) {
  return [fields[name] && `${name}-error`, help && `${name}-help`].filter(Boolean).join(" ") || undefined;
}

/** A password box with a show/hide button. Every new box starts hidden. An error replaces the help text. */
function PasswordField({ name, label, help: helpText, fields, ...input }) {
  const [shown, setShown] = useState(false);
  const help = !fields[name] && helpText;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="password-box">
        <input id={name} name={name} type={shown ? "text" : "password"} required spellCheck={false} autoCapitalize="none"
          aria-invalid={Boolean(fields[name])} aria-describedby={describedBy(fields, name, help)} {...input} />
        <button type="button" className="eye" onClick={() => setShown(!shown)}
          aria-label={shown ? t("Hide {label}", { label: label.toLowerCase() }) : t("Show {label}", { label: label.toLowerCase() })}>
          <Icon name={shown ? "eyeOff" : "eye"} />
        </button>
      </div>
      {help && <span id={`${name}-help`} className="help">{help}</span>}
      <FieldError fields={fields} name={name} />
    </div>
  );
}

export default function LoginPage() {
  const { user, notice, login, register } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("signin");
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false); // false, or what is running: true (sign in) or "register"
  const registering = tab === "register";

  if (user) return <Navigate to={homeFor(user)} replace />;

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  function switchTab(next) {
    if (next === tab) return;
    glide(() => {
      setTab(next);
      setError("");
      setFields({});
      setSuccess("");
    });
  }

  // Left and right arrow keys move between the two tabs, like tabs everywhere else.
  function tabKeys(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.currentTarget.querySelector('[aria-selected="false"]').focus();
    switchTab(registering ? "signin" : "register");
  }

  async function quickLogin(email, password) {
    setError("");
    setBusy(true);
    try {
      const loggedIn = await login(email, password);
      navigate(homeFor(loggedIn), { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setFields({});
    if (registering && form.password !== form.confirm) {
      setFields({ confirm: "Passwords do not match." });
      return;
    }
    setBusy(registering ? "register" : true);
    try {
      if (!registering) {
        const loggedIn = await login(form.email, form.password);
        navigate(homeFor(loggedIn), { replace: true });
      } else {
        const data = await register({ full_name: form.full_name, email: form.email, password: form.password,
          privacy_accepted: form.privacy, privacy_version: PRIVACY_VERSION });
        glide(() => {
          setTab("signin");
          setForm({ ...EMPTY, email: form.email });
          setSuccess(data.message);
        });
      }
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  // One message at a time: the newest result wins over the reason the user landed here.
  const message = error ? { kind: "error", text: error } : success ? { kind: "success", text: success } : notice;

  return (
    <main className="login">
      <section className="login-art" aria-label={t("About CardioXplain")}>
        <p className="login-logo">
          {/* Light logo on the dark desktop panel, full-colour logo on the white phone page. */}
          <picture>
            <source srcSet={logoLight} media="(min-width: 821px)" />
            <img src={logo} alt="CardioXplain" width="170" height="32" />
          </picture>
        </p>
        <p className="login-tagline">XAI-Driven Framework for Risk Assessment</p>
        {/* Heart and text are one group in the space under the logo. Hidden on phones. */}
        <div className="login-story">
          <LoginHeart />
          <p className="login-line">{t("Understand your risk.")} <span>{t("Know what influences it.")}</span></p>
          <p className="login-more">{t("Explore cardiovascular risk factors through transparent, explainable AI.")}</p>
        </div>
      </section>

      <section className="login-panel">
        <LanguageMenu />
        <div className="login-form">
          <h1>{registering ? t("Create your account") : t("Welcome back")}</h1>
          <p className="page-lead">{registering ? t("Get started with CardioXplain") : t("Sign in to your CardioXplain account")}</p>

          <div role="tablist" aria-label={t("Sign in or create an account")} className="login-tabs" onKeyDown={tabKeys}>
            <button type="button" role="tab" id="tab-signin" aria-controls="login-panel" aria-selected={!registering}
              tabIndex={registering ? -1 : 0} onClick={() => switchTab("signin")}>
              {t("Sign in")}
            </button>
            <button type="button" role="tab" id="tab-register" aria-controls="login-panel" aria-selected={registering}
              tabIndex={registering ? 0 : -1} onClick={() => switchTab("register")}>
              {t("Create account")}
            </button>
          </div>

          {message && (
            <p role={message.kind === "error" ? "alert" : "status"} className={`login-status login-${message.kind}`}>
              {message.kind !== "success" && <Icon name="alert" />}{t(message.text)}
            </p>
          )}

          <form id="login-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} onSubmit={submit}>
            {registering && (
              <div className="field">
                <label htmlFor="full_name">{t("Full name")}</label>
                <input id="full_name" name="full_name" autoComplete="name" value={form.full_name} onChange={change} required
                  aria-invalid={Boolean(fields.full_name)} aria-describedby={describedBy(fields, "full_name")} />
                <FieldError fields={fields} name="full_name" />
              </div>
            )}
            <div className="field">
              <label htmlFor="email">{t("Email address")}</label>
              <input id="email" name="email" type="email" autoComplete={registering ? "email" : "username"} value={form.email} onChange={change} required
                aria-invalid={Boolean(fields.email)} aria-describedby={describedBy(fields, "email")} />
              <FieldError fields={fields} name="email" />
            </div>
            {/* key: switching tab makes a new box, so a shown password is hidden again. */}
            <PasswordField key={tab} name="password" label={t("Password")} fields={fields} value={form.password} onChange={change}
              autoComplete={registering ? "new-password" : "current-password"}
              help={registering && t("At least 8 characters, with an uppercase letter, a lowercase letter and a number.")} />
            {registering && (
              <PasswordField name="confirm" label={t("Confirm password")} fields={fields} value={form.confirm} onChange={change}
                autoComplete="new-password" />
            )}
            {registering && (
              <div className="field">
                <label className="login-agree">
                  <input type="checkbox" name="privacy" checked={form.privacy} required
                    onChange={(event) => setForm({ ...form, privacy: event.target.checked })}
                    aria-invalid={Boolean(fields.privacy_accepted)} aria-describedby={describedBy(fields, "privacy_accepted")} />
                  <span>{rich("I have read the <link>Privacy Notice</link> and agree that my health answers are stored and partly sent to DeepSeek, an AI company in China.", {},
                    { link: (words) => <a href="/privacy" target="_blank" rel="noopener">{words}</a> })}</span>
                </label>
                <FieldError fields={fields} name="privacy_accepted" />
              </div>
            )}
            <button type="submit" className="login-submit" disabled={busy}>
              {busy === "register" ? t("Creating account...") : busy ? t("Signing in...") : registering ? t("Create my account") : t("Sign in")}
            </button>
          </form>

          {import.meta.env.DEV && QUICK_LOGINS.length > 0 && (
            <div className="quick-login">
              <p>Quick login (dev only)</p>
              {QUICK_LOGINS.map(([label, email, password]) => (
                <button key={label} type="button" disabled={busy} onClick={() => quickLogin(email, password)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <p className="help login-note">
            {t("CardioXplain is an educational research tool. Its risk estimates are not a medical diagnosis or a substitute for professional medical advice.")}{" "}
            <Link to="/privacy">{t("Privacy Notice")}</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
