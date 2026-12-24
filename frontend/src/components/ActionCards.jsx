import { Link } from "react-router";
import { t } from "../i18n.jsx";
import Icon from "./Icon.jsx";
import "./ActionCards.css";

/** Large links to the next steps, inside a .dash-actions section. items: [to, label, icon, tone, about]. */
export default function ActionCards({ items }) {
  return (
    <ul className="actions">
      {items.map(([to, label, icon, tone, about]) => (
        <li key={to}>
          <Link className={`action action-${tone}`} to={to}>
            <span className="action-icon"><Icon name={icon} /></span>
            <span>{t(label)} <small>{t(about)}</small></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
