import { useLayoutEffect, useState } from "react";
import { t } from "../i18n.jsx";
import { Link, NavLink, useLocation, useNavigate, useNavigationType } from "react-router";
import { homeFor, useAuth } from "../auth.jsx";
import logo from "../assets/logo-full.webp";
import { initials } from "../format.js";
import useMedia from "../useMedia.js";
import Icon from "./Icon.jsx";
import LanguageMenu from "./LanguageMenu.jsx";
import Modal from "./Modal.jsx";
import { useTour } from "../tour.jsx";
import "./Layout.css";

// Menu groups: [name, links]. The names show on desktop only; the phone tab bar has icons only.
const USER_LINKS = [
  ["Overview", [
    ["/dashboard", "Dashboard", "home"],
    ["/assessment", "New Assessment", "plus"],
    ["/history", "My History", "list"],
  ]],
  ["Health Tools", [
    ["/simulator", "What-If Simulator", "gauge"],
    ["/plan", "Health Action Plan", "calendar"],
    ["/navigator", "Care Navigator", "chat"],
  ]],
];
const ADMIN_LINKS = [
  ["Administration", [
    ["/admin", "Model Performance", "chart"],
    ["/admin/users", "User Management", "user"],
  ]],
];

// The user's "hide menu" choice is remembered in this browser only (private windows may not allow it).
function savedHidden() {
  try {
    return localStorage.getItem("cx-sidebar") === "hidden";
  } catch {
    return false;
  }
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const tour = useTour();
  const [leaving, setLeaving] = useState(false); // the tour would close a page with something typed in it
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const how = useNavigationType();
  const groups = user.role === "admin" ? ADMIN_LINKS : USER_LINKS;
  const [hidden, setHidden] = useState(savedHidden);
  // Small laptops always get the icon-only sidebar, so the page keeps its width.
  const narrow = useMedia("(min-width: 1101px) and (max-width: 1279px)");
  const rail = hidden || narrow;

  // A new page opens at the top. Back and Forward (POP) keep the browser's own scroll position.
  useLayoutEffect(() => {
    if (how !== "POP") document.documentElement.scrollTop = 0;
  }, [pathname, how]);

  function toggleSidebar() {
    setHidden(!hidden);
    try {
      localStorage.setItem("cx-sidebar", hidden ? "shown" : "hidden");
    } catch {
      // not remembered, still works for this visit
    }
  }

  // Pages whose input is lost when they close mark it with data-unsaved.
  function replayTour() {
    if (pathname !== "/dashboard" && document.querySelector("main [data-unsaved]")) setLeaving(true);
    else tour.start("tour-replay");
  }

  function signOut() {
    logout();
    navigate("/login");
  }

  return (
    <>
      <a className="skip-link" href="#main">{t("Skip to content")}</a>
      {/* Desktop: sidebar on the left, page on the right. Phones: top bar plus bottom tab bar. */}
      <div className={rail ? "shell shell-rail" : "shell"}>
      <header className="topbar">
        <div className="sidebar-head">
          <Link className="logo" to={homeFor(user)} aria-label={t("CardioXplain home")}>
            <img src={logo} alt="" width="211" height="40" />
          </Link>
          {!narrow && (
            <button type="button" className="sidebar-toggle" onClick={toggleSidebar} title={hidden ? t("Show menu") : t("Hide menu")}>
              <Icon name="left" />
              <span className="visually-hidden">{hidden ? t("Show menu") : t("Hide menu")}</span>
            </button>
          )}
        </div>
        <nav className="mainnav" aria-label={t("Main")}>
          {groups.map(([group, links]) => (
            <div key={group} className="nav-group" role="group" aria-label={t(group)}>
              <span className="nav-title" aria-hidden="true">{t(group)}</span>
              {links.map(([to, label, icon]) => (
                // end: "/admin" is not also active on "/admin/users". Plan History belongs to the plan, so that one stays active.
                // title: a tooltip when the narrow sidebar shows icons only.
                <NavLink key={to} to={to} end={to !== "/plan"} title={t(label)}>
                  <Icon name={icon} />
                  <span className="nav-label">{t(label)}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="me">
          <span className="account">
            <span className="avatar" aria-hidden="true">{initials(user.full_name)}</span>
            <span className="me-text">
              <span className="me-name" title={user.full_name}>{user.full_name}</span>
              <small>{user.role === "admin" ? t("Administrator") : t("General User")}</small>
            </span>
          </span>
          {tour.allowed && (
            <button type="button" id="tour-replay" className="signout tour-button" onClick={replayTour} title={t("Quick Tour")}>
              <Icon name="compass" />
              <span className="signout-label">{t("Quick Tour")}</span>
            </button>
          )}
          <LanguageMenu />
          <button type="button" className="signout" onClick={signOut} title={t("Sign Out")}>
            <Icon name="logout" />
            <span className="signout-label">{t("Sign Out")}</span>
          </button>
        </div>
      </header>
      <div className="page">
      <main id="main" tabIndex="-1">
        {children}
        {leaving && (
          <Modal labelledBy="leave-page" returnTo="tour-replay" onClose={() => setLeaving(false)} className="modal-small">
            <h2 id="leave-page">{t("Leave this page for the tour?")}</h2>
            <p>{t("The tour runs on the Dashboard. What you have entered on this page will be lost.")}</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-light" data-first onClick={() => setLeaving(false)}>{t("Stay Here")}</button>
              <button type="button" onClick={() => { setLeaving(false); tour.start("tour-replay"); }}>{t("Go to Dashboard")}</button>
            </div>
          </Modal>
        )}
      </main>
      <footer className="app-footer">
        <p>
          {/* On desktop the name and the year move to the last line. */}
          <span className="footer-phone"><strong>CardioXplain</strong> · </span>
          {t("Final Year Project")}, Universiti Malaysia Pahang Al-Sultan Abdullah (UMPSA)<span className="footer-phone">, 2026</span>
        </p>
        <p>
          {t("For education only. Results are not a medical diagnosis; always consult a qualified healthcare professional.")}{" "}
          <Link to="/privacy">{t("Privacy Notice")}</Link>
        </p>
        <div className="footer-legal">
          <span>CardioXplain · 2026</span>
          <span>XAI-Driven Framework for Risk Assessment</span>
          <span>Malaysia</span>
        </div>
      </footer>
      </div>
      </div>
    </>
  );
}
