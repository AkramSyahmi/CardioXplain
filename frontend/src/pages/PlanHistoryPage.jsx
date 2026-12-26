// Every health plan of the user, newest first (UC-1000). The list comes from the history, which knows who has a plan.
import { useEffect, useState } from "react";
import { t } from "../i18n.jsx";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { hasTicks, loadTicks, ticksKey } from "../components/PlanCalendar.jsx";
import { categoryClass } from "../components/RiskGauge.jsx";
import Skeleton from "../components/Skeleton.jsx";
import { formatDate, formatDateTime } from "../format.js";
import "./PlanHistoryPage.css";

/** Ticks are in the browser. No record is not the same as nothing done, so it never shows as 0. */
function progressOf(prediction) {
  const key = ticksKey({ prediction_id: prediction.prediction_id, generated_at: prediction.plan_generated_at });
  if (!hasTicks(key)) return <span className="help">{t("Not available in this browser")}</span>;
  const n = loadTicks(key).size;
  return n === 1 ? t("1 task ticked") : t("{n} tasks ticked", { n });
}

export default function PlanHistoryPage() {
  const [predictions, setPredictions] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/history").then((data) => setPredictions(data.predictions)).catch((err) => setError(err.message));
  }, []);

  const plans = predictions?.filter((p) => p.plan_generated_at);
  const latestId = predictions?.[0]?.prediction_id;

  return (
    <>
      <PageHeader icon="calendar" title={t("Plan History")} lead={t("Every health plan you have made. Previous plans are read-only.")}>
        <Link className="btn btn-light" to="/plan">{t("Health Action Plan")}</Link>
      </PageHeader>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      {!plans && !error && <Skeleton lines={5} />}
      {plans?.length === 0 && (
        <div className="empty">
          <p>{t("You have not made a health plan yet.")}</p>
          <p><Link className="btn btn-primary" to="/plan">{t("Create My Plan")}</Link></p>
        </div>
      )}
      {plans?.length > 0 && (
        <section className="card plan-list" aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="card-title">{t("Your plans")}</h2>
          <div className="table-scroll">
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">{t("Plan made")}</th>
                  <th scope="col">{t("Assessment")}</th>
                  <th scope="col">{t("Progress")}</th>
                  <th scope="col">{t("Details")}</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => {
                  const current = p.prediction_id === latestId;
                  return (
                    <tr key={p.prediction_id}>
                      <td>{formatDateTime(p.plan_generated_at)}{current && <span className="plan-current">{t("Current plan")}</span>}</td>
                      <td><span className="plan-basis">{formatDate(p.prediction_date)} <span className={`chip ${categoryClass(p.risk_category)}`}>{p.risk_percent}%, {t(p.risk_category)}</span></span></td>
                      <td>{progressOf(p)}</td>
                      <td>
                        <Link to={current ? "/plan" : `/plan/${p.prediction_id}`}>
                          {t("View Plan")} <span className="visually-hidden">{t("made on {date}", { date: formatDateTime(p.plan_generated_at) })}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="help plan-list-note">{t("Ticks are saved only in the browser where you made them. \"Not available\" means that this browser has no record. It does not mean that nothing was done.")}</p>
        </section>
      )}
    </>
  );
}
