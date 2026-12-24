// UC-800 Manage User Accounts (Figure 3.35).
import { useCallback, useEffect, useState } from "react";
import { t } from "../i18n.jsx";
import { apiRequest } from "../api.js";
import FieldError from "../components/FieldError.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import PageHeader from "../components/PageHeader.jsx";
import "./AdminPages.css";
import { described, formatDate } from "../format.js";
import Skeleton from "../components/Skeleton.jsx";
import { useAuth } from "../auth.jsx";
import useMedia from "../useMedia.js";
import AccountRow, { AccountDialog } from "./AccountRow.jsx";

const ROLE_NAMES = { admin: "Administrator", general_user: "General User" };
const EMPTY = { full_name: "", email: "", role: "general_user", password: "" };
const GROUP_NAMES = { admin: "Administrators", general_user: "General users" };

/** One group per role: the known roles always (empty ones say so), plus any other role found in the data. */
function groupByRole(users) {
  const roles = [...new Set([...Object.keys(GROUP_NAMES), ...users.map((u) => u.role)])];
  return roles.map((role) => ({ role, name: GROUP_NAMES[role] ?? role, users: users.filter((u) => u.role === role) }));
}

/** Phones and tablets: the controls stay in the row. */
function UserRow({ user, onUpdated }) {
  const [role, setRole] = useState(user.role);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(changes, done) {
    setBusy(true);
    setMessage("");
    try {
      const data = await apiRequest(`/admin/users/${user.user_id}`, { method: "PATCH", body: changes });
      onUpdated(data.user);
      setMessage(done);
      return true;
    } catch (err) {
      setMessage(err.fields?.password || err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (await update({ password }, "Password reset.")) setPassword("");
  }

  const nextStatus = user.status === "active" ? "inactive" : "active";
  return (
    <tr>
      <td className="user-cell"><span>{user.full_name}</span><small>{user.email}</small></td>
      <td>
        <select aria-label={t("Role for {name}", { name: user.full_name })} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="general_user">{t(ROLE_NAMES.general_user)}</option>
          <option value="admin">{t(ROLE_NAMES.admin)}</option>
        </select>
        {/* Appears only after another role is picked, so an unchanged row has nothing to press by mistake. */}
        {role !== user.role && (
          <button type="button" className="save-role" disabled={busy} onClick={() => update({ role }, "Saved.")}>
            {t("Save Role")}
          </button>
        )}
      </td>
      <td><span className={user.status === "active" ? "chip chip-active status" : "chip status"}>{t(user.status)}</span></td>
      <td>{formatDate(user.created_at)}</td>
      <td className="row-actions">
        <button type="button" className={user.status === "active" ? "danger" : ""} disabled={busy}
          onClick={() => update({ status: nextStatus }, nextStatus === "active" ? "Activated." : "Deactivated.")}>
          {user.status === "active" ? t("Deactivate") : t("Activate")}
        </button>
        {/* Password reset stays folded away so each row is one line until it is needed. */}
        <details className="pw-reset">
          <summary>{t("Set New Password")}</summary>
          <div className="pw-pop">
            <input type="password" aria-label={t("New password for {name}", { name: user.full_name })} placeholder={t("New password")}
              value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" disabled={busy || !password} onClick={resetPassword}>{t("Reset Password")}</button>
          </div>
        </details>
        {message && <p role="status" className="row-message">{t(message)}</p>}
      </td>
    </tr>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null); // [sentence, user, "error" when it failed]
  const [creating, setCreating] = useState(false);
  const { user: me } = useAuth();
  const desktop = useMedia("(min-width: 1101px)");
  const [search, setSearch] = useState("");
  const [asked, setAsked] = useState(null); // desktop: { kind, user } of the open account dialog

  useEffect(() => {
    apiRequest("/admin/users").then((data) => setUsers(data.users)).catch((err) => setLoadError(err.message));
  }, []);

  function replaceUser(updated) {
    // A new role moves the row to another group, so say where it went.
    const old = users.find((u) => u.user_id === updated.user_id);
    if (old && old.role !== updated.role) {
      setNotice(["{name} is now in {group}.", updated]);
    }
    setUsers((list) => list.map((u) => (u.user_id === updated.user_id ? updated : u)));
  }

  function openCreate() {
    setForm(EMPTY);
    setError("");
    setFields({});
    setCreating(true);
  }

  const closeCreate = useCallback(() => setCreating(false), []);
  const closeAsked = useCallback(() => setAsked(null), []);

  // Desktop shows the message over the page for a few seconds. Phones keep it above the list.
  useEffect(() => {
    if (!desktop || !notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [desktop, notice]);

  function accountChanged(updated) {
    const { kind, user } = asked;
    setAsked(null);
    // An administrator who gives up the role has no access here any more: start again as a general user.
    if (user.user_id === me.user_id && updated.role !== "admin") { window.location.reload(); return; }
    replaceUser(updated);
    if (kind === "password") setNotice(["New password set for {name}.", updated]);
    if (kind === "deactivate") setNotice(["{name} was deactivated.", updated]);
  }

  async function reactivate(user) {
    try {
      const data = await apiRequest(`/admin/users/${user.user_id}`, { method: "PATCH", body: { status: "active" } });
      replaceUser(data.user);
      setNotice(["{name} is active again.", data.user]);
    } catch (err) {
      setNotice([err.message, user, "error"]);
    }
  }

  // The same two rules as the server: nobody deactivates themselves, and one active administrator always stays.
  const activeAdmins = (users ?? []).filter((u) => u.role === "admin" && u.status === "active");
  const guard = (user) => ({ isYou: user.user_id === me.user_id, lastAdmin: activeAdmins.length === 1 && activeAdmins[0].user_id === user.user_id });
  const wanted = desktop ? search.trim().toLowerCase() : "";
  const found = (users ?? []).filter((u) => `${u.full_name}\n${u.email}`.toLowerCase().includes(wanted));
  const groups = groupByRole(found).filter((group) => !wanted || group.users.length > 0);

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function createUser(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    try {
      const data = await apiRequest("/admin/users", { method: "POST", body: form });
      setUsers((list) => [...list, data.user]);
      closeCreate();
      setNotice(["{name} was created and added to {group}.", data.user]);
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader icon="user" title={t("User Management")} lead={t("Create accounts, deactivate users and reset passwords.")}>
        {users && <span className="chip">{users.length === 1 ? t("1 account") : t("{n} accounts", { n: users.length })}</span>}
        <button type="button" id="create-user" className="btn btn-primary" onClick={openCreate}>
          <span className="go go-light"><Icon name="plus" /></span>{t("Create User")}
        </button>
      </PageHeader>
      {loadError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(loadError)}</p>}
      {!users && !loadError && <Skeleton lines={6} />}
      {notice && <p key={notice[0] + notice[1].user_id} role={notice[2] ? "alert" : "status"} className={notice[2] ? "users-notice is-error" : "users-notice"}>{t(notice[0], { name: notice[1].full_name, group: t(GROUP_NAMES[notice[1].role] ?? notice[1].role) })}</p>}
      {users && desktop && (
        <div className="account-search">
          <Icon name="search" />
          <input type="search" aria-label={t("Search accounts")} placeholder={t("Search by name or email")} value={search} onChange={(event) => setSearch(event.target.value)} />
          <span role="status" className="visually-hidden">{wanted && t("Accounts found: {n}", { n: found.length })}</span>
        </div>
      )}
      {users && groups.length === 0 && <div className="empty"><p>{t("No account matches this search.")}</p></div>}
      {users && groups.map((group) => (
        <section key={group.role} className="card users-group" aria-labelledby={`group-${group.role}`}>
          <h2 id={`group-${group.role}`} className="users-group-head">
            {t(group.name)} <span className="chip">{group.users.length}</span>
          </h2>
          {group.users.length === 0 ? <p className="help">{group.role === "admin" ? t("No administrators yet.") : t("No general users yet.")}</p> : desktop ? (
            <table className="accounts" aria-label={t(group.name)}>
              <thead>
                <tr><th>{t("User")}</th><th>{t("Status")}</th><th>{t("Created")}</th><th><span className="visually-hidden">{t("Actions")}</span></th></tr>
              </thead>
              <tbody>
                {group.users.map((u) => (
                  <AccountRow key={u.user_id} user={u} guard={guard(u)} onAsk={(kind) => setAsked({ kind, user: u })} onActivate={() => reactivate(u)} />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="table-scroll users-card">
              <table aria-label={t(group.name)}>
                <thead>
                  <tr><th>{t("User")}</th><th>{t("Role")}</th><th>{t("Status")}</th><th>{t("Created")}</th><th>{t("Actions")}</th></tr>
                </thead>
                <tbody>
                  {group.users.map((u) => <UserRow key={u.user_id} user={u} onUpdated={replaceUser} />)}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      {creating && (
      <Modal labelledBy="create-heading" returnTo="create-user" onClose={closeCreate}>
      <h2 id="create-heading">{t("Create a user")}</h2>
      <p className="help">{t("The new user signs in with the temporary password. Share it with them privately.")}</p>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      <form onSubmit={createUser} noValidate>
        <div className="field-grid">
        <div className="field">
          <label htmlFor="new_full_name">{t("Full name")}</label>
          <input id="new_full_name" name="full_name" value={form.full_name} onChange={change} {...described(fields, "full_name")} />
          <FieldError fields={fields} name="full_name" />
        </div>
        <div className="field">
          <label htmlFor="new_email">{t("Email")}</label>
          <input id="new_email" name="email" type="email" value={form.email} onChange={change} {...described(fields, "email")} />
          <FieldError fields={fields} name="email" />
        </div>
        <div className="field">
          <label htmlFor="new_role">{t("Role")}</label>
          <select id="new_role" name="role" value={form.role} onChange={change} {...described(fields, "role")}>
            <option value="general_user">{t(ROLE_NAMES.general_user)}</option>
            <option value="admin">{t(ROLE_NAMES.admin)}</option>
          </select>
          <FieldError fields={fields} name="role" />
        </div>
        <div className="field">
          <label htmlFor="new_password">{t("Temporary password")}</label>
          <input id="new_password" name="password" type="password" value={form.password} onChange={change} {...described(fields, "password")} />
          <FieldError fields={fields} name="password" />
        </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-light" onClick={closeCreate}>{t("Cancel")}</button>
          <button type="submit" disabled={busy}>{busy ? t("Saving...") : t("Save User")}</button>
        </div>
      </form>
      </Modal>
      )}
      {asked && <AccountDialog key={asked.kind} {...asked} isYou={asked.user.user_id === me.user_id} onDone={accountChanged} onClose={closeAsked} />}
    </>
  );
}
