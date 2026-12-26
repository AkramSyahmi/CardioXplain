import { Link } from "react-router";
import { t } from "../i18n.jsx";
import { formatDateTime } from "../format.js";
import { categoryClass } from "./RiskGauge.jsx";

/**
 * Past assessments with a View link each (dashboard and history page). Read-only (UC-600).
 * latestId: also link to the health plan of each result that has one. The plan of the latest result is the active one.
 */
export default function HistoryTable({ predictions, latestId }) {
  return (
    // Wide tables scroll inside their box on phones, never the whole page.
    <div className="table-scroll">
    <table className="history-table">
      <thead>
        <tr>
          <th scope="col">{t("Date")}</th>
          <th scope="col">{t("Risk score")}</th>
          <th scope="col">{t("Category")}</th>
          <th scope="col">{t("Details")}</th>
        </tr>
      </thead>
      <tbody>
        {predictions.map((p) => (
          <tr key={p.prediction_id}>
            <td>{formatDateTime(p.prediction_date)}</td>
            <td>{p.risk_percent}%</td>
            <td><span className={`chip ${categoryClass(p.risk_category)}`}>{t(p.risk_category)}</span></td>
            <td>
              {/* First, so the View links stay in one line down the table. */}
              {latestId && p.plan_generated_at && (
                <Link className="plan-link" to={p.prediction_id === latestId ? "/plan" : `/plan/${p.prediction_id}`}>
                  {t("View Plan")} <span className="visually-hidden">{t("made for the result of {date}", { date: formatDateTime(p.prediction_date) })}</span>
                </Link>
              )}
              <Link to={`/result/${p.prediction_id}`}>
                {t("View")} <span className="visually-hidden">{t("result of {date}", { date: formatDateTime(p.prediction_date) })}</span>
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
