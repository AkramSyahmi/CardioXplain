// Desktop language selector: the sidebar's account area and the login page. The names stay in their own language, so
// people can always find theirs.
import { useRef } from "react";
import { LANGUAGES, setLanguage, t, useLanguage } from "../i18n.jsx";
import Icon from "./Icon.jsx";
import "./LanguageMenu.css";

export default function LanguageMenu() {
  const lang = useLanguage();
  const menu = useRef(null);
  const name = LANGUAGES.find(([code]) => code === lang)[1];

  function close() {
    menu.current.open = false;
  }

  return (
    <details className="language" ref={menu}
      onKeyDown={(event) => { if (event.key === "Escape") { close(); menu.current.querySelector("summary").focus(); } }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
      <summary title={t("Language")} aria-label={`${t("Language")}: ${name}`}>
        <Icon name="globe" />
        <span className="language-name">{name}</span>
        <Icon name="updown" size={16} />
      </summary>
      {/* tabIndex: a click inside keeps the focus in the menu, also in Safari. */}
      <div className="language-options" role="group" aria-label={t("Language")} tabIndex={-1}>
        {LANGUAGES.map(([code, label]) => (
          <button key={code} type="button" lang={code} aria-pressed={code === lang}
            onClick={() => { setLanguage(code); close(); menu.current.querySelector("summary").focus(); }}>
            <Icon name="check" size={16} />{label}
          </button>
        ))}
      </div>
    </details>
  );
}
