import { Link } from "react-router";
import { t } from "../i18n.jsx";
import Icon from "../components/Icon.jsx";
import "./AdminPages.css";

export default function NotFoundPage() {
  return (
    <main className="not-found">
      <div className="card">
        <span className="not-found-icon" aria-hidden="true"><Icon name="heart" size={40} /></span>
        <h1>{t("Page not found")}</h1>
        <p>
          <Link className="btn btn-primary" to="/">{t("Go to the Home Page")}</Link>
        </p>
      </div>
    </main>
  );
}
