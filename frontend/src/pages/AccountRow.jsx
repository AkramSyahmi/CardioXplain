// Desktop parts of User Management: one account's row with its three-dot menu, and the dialogs the menu opens.
import { useRef, useState } from "react";
import { apiRequest } from "../api.js";
import FieldError from "../components/FieldError.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { described, formatDate, initials } from "../format.js";
import { rich, t } from "../i18n.jsx";

const MENU_WIDTH = 264; // px, as in AdminPages.css
const MENU_ROOM = 230; // px; with less room below the button, the menu opens upwards

/** The three-dot menu. The browser's own popover closes it on Escape or a click elsewhere and gives the focus back. */
function RowMenu({ user, items }) {
  const menu = useRef(null);
  const id = `menu-${user.user_id}`;
  const close = () => menu.current?.hidePopover?.(); // the row can be gone: a new role moves it to the other group
  const choices = () => [...menu.current.querySelectorAll("button")];

  function place(event) {
    if (event.newState !== "open") return;
    const button = document.getElementById(`actions-${user.user_id}`).getBoundingClientRect();
    const up = button.bottom + MENU_ROOM > window.innerHeight;
    menu.current.style.setProperty("--from", up ? "6px" : "-6px"); // it comes out of the button and goes back to it
    Object.assign(menu.current.style, {
      left: `${button.right - MENU_WIDTH}px`,
      top: up ? "auto" : `${button.bottom + 6}px`,
      bottom: up ? `${window.innerHeight - button.top + 6}px` : "auto",
      transformOrigin: up ? "calc(100% - 20px) 100%" : "calc(100% - 20px) 0",
    });
  }

  function onToggle(event) {
    if (event.newState !== "open") return;
    choices()[0].focus();
    // The menu does not travel with the page, so scrolling or resizing closes it.
    window.addEventListener("scroll", close, { once: true });
    window.addEventListener("resize", close, { once: true });
  }

  function onKeyDown(event) {
    const all = choices();
    const now = all.indexOf(document.activeElement);
    const next = { ArrowDown: (now + 1) % all.length, ArrowUp: (now - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      all[next].focus();
    } else if (event.key === "Tab") {
      close();
    }
  }

  return (
    <>
      <button type="button" id={`actions-${user.user_id}`} className="row-dots" popoverTarget={id} aria-haspopup="menu"
        aria-label={t("Actions for {name}", { name: user.full_name })}>
        <Icon name="dots" />
      </button>
      <div id={id} className="row-menu" popover="auto" role="menu" aria-label={t("Actions for {name}", { name: user.full_name })}
        ref={menu} onBeforeToggle={place} onToggle={onToggle} onKeyDown={onKeyDown}>
        {items.map(({ label, blocked, danger, onPick }) => (
          // A blocked choice stays reachable, so the reason under it can be read.
          <button key={label} type="button" role="menuitem" tabIndex={-1} className={danger ? "is-danger" : undefined} aria-disabled={Boolean(blocked)}
            onClick={() => { if (!blocked) { close(); onPick(); } }}>
            {label}
            {blocked && <small>{blocked}</small>}
          </button>
        ))}
      </div>
    </>
  );
}

/** guard: { isYou, lastAdmin }. The server checks the same two rules again. */
export default function AccountRow({ user, guard, onAsk, onActivate }) {
  const active = user.status === "active";
  const items = [
    { label: t("Change Role"), onPick: () => onAsk("role"), blocked: guard.lastAdmin && t("This is the only active administrator.") },
    { label: t("Set New Password"), onPick: () => onAsk("password") },
    active
      ? { label: t("Deactivate Account"), danger: true, onPick: () => onAsk("deactivate"),
        blocked: guard.isYou ? t("You cannot deactivate your own account.") : guard.lastAdmin && t("This is the only active administrator.") }
      : { label: t("Reactivate Account"), onPick: onActivate },
  ];
  return (
    <tr className={active ? undefined : "is-inactive"}>
      <td>
        <div className="account-cell">
          <span className="avatar" aria-hidden="true">{initials(user.full_name)}</span>
          <div>
            <span className="account-name"><b title={user.full_name}>{user.full_name}</b>{guard.isYou && <span className="you">{t("You")}</span>}</span>
            <small title={user.email}>{user.email}</small>
          </div>
        </div>
      </td>
      <td><span className={active ? "chip chip-active status" : "chip chip-inactive status"}>{t(user.status)}</span></td>
      <td>{formatDate(user.created_at)}</td>
      <td><RowMenu user={user} items={items} /></td>
    </tr>
  );
}

const DIALOGS = {
  role: { title: "Change role", save: "Change Role" },
  password: { title: "Set a new password", save: "Set Password" },
  deactivate: { title: "Deactivate this account?", save: "Deactivate" },
};
const ROLES = [
  ["admin", "Administrator", "Manages accounts and sees model performance."],
  ["general_user", "General User", "Checks their own heart risk and gets a health plan."],
];

/** kind: "role", "password" or "deactivate". onDone gets the account as the server saved it. */
export function AccountDialog({ kind, user, isYou, onDone, onClose }) {
  const [role, setRole] = useState(user.role);
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { title, save } = DIALOGS[kind];

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    try {
      const changes = { role: { role }, password: { password }, deactivate: { status: "inactive" } }[kind];
      const data = await apiRequest(`/admin/users/${user.user_id}`, { method: "PATCH", body: changes });
      onDone(data.user);
    } catch (err) {
      setFields(err.fields || {});
      setError(Object.keys(err.fields ?? {}).length ? "" : err.message); // a field shows its own message
      setBusy(false);
    }
  }

  return (
    <Modal labelledBy="account-heading" returnTo={`actions-${user.user_id}`} onClose={onClose} className="modal-small">
      <h2 id="account-heading">{t(title)}</h2>
      <div className="account-who">
        <span className="avatar" aria-hidden="true">{initials(user.full_name)}</span>
        <div><b>{user.full_name}</b><small>{user.email}</small></div>
      </div>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      <form onSubmit={submit} noValidate>
        {kind === "role" && (
          <fieldset className="role-options">
            <legend className="visually-hidden">{t("Role")}</legend>
            {ROLES.map(([value, name, note]) => (
              <label key={value}>
                <input type="radio" name="role" value={value} checked={role === value} data-first={role === value || undefined} onChange={() => setRole(value)} />
                <span>{t(name)}<small>{t(note)}</small></span>
              </label>
            ))}
            <FieldError fields={fields} name="role" />
          </fieldset>
        )}
        {kind === "role" && isYou && role !== "admin" && <p className="help">{rich("<b>This is your own account.</b> You will lose access to the administrator pages.")}</p>}
        {kind === "password" && (
          <div className="field">
            <label htmlFor="account-password">{t("New password")}</label>
            <input id="account-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)}
              {...described(fields, "password", "password-help")} />
            <FieldError fields={fields} name="password" />
            <p id="password-help" className="help">
              {isYou ? rich("<b>This is your own account.</b> You will be signed out and must sign in with the new password.")
                : t("They will be signed out. Share the new password with them privately.")}
            </p>
          </div>
        )}
        {kind === "deactivate" && <p className="account-note">{t("They will be signed out and cannot sign in again until you reactivate the account. Their saved data is kept.")}</p>}
        <div className="modal-actions">
          {/* Deactivate starts on Cancel, so pressing Enter by habit changes nothing. */}
          <button type="button" className="btn btn-light" data-first={kind === "deactivate" || undefined} onClick={onClose}>{t("Cancel")}</button>
          <button type="submit" className={kind === "deactivate" ? "is-danger" : undefined}
            disabled={busy || (kind === "role" && role === user.role) || (kind === "password" && !password)}>
            {busy ? t("Saving...") : t(save)}
          </button>
        </div>
      </form>
    </Modal>
  );
}
