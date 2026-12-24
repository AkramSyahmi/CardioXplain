// UC-900 Monitor Model Performance (Figure 3.34).
import { useEffect, useState } from "react";
import { locale, t } from "../i18n.jsx";

const LOG_PREVIEW = 10; // the log can hold 50 rows; the rest are one click away
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatTile from "../components/StatTile.jsx";
import { formatDateTime, logAction, logDescription } from "../format.js";
import "./AdminPages.css";
import Skeleton from "../components/Skeleton.jsx";

const CATEGORY_ORDER = ["Low", "Moderate", "High"];
/** Risk categories always read Low, Moderate, High (the API sends them alphabetically). */
const byRisk = (categories) => Object.entries(categories)
  .sort(([a], [b]) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b));
const count = (value) => value.toLocaleString(locale()); // 13720 -> 13,720

const percent = (value) => `${(value * 100).toFixed(1)}%`;

/** Loads one admin endpoint; each section shows its own error. */
function useAdminData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiRequest(path).then(setData).catch((err) => setError(err.message));
  }, [path]);
  return [data, error];
}

function Metrics({ metrics, training }) {
  const cm = metrics.confusion_matrix;
  return (
    <>
      <p className="help">{t("Results on {n} unseen test records.", { n: count(metrics.test_rows) })}</p>
      <ul className="stats stats-5" aria-label={t("Model metrics")}>
        <StatTile label={t("Accuracy")} value={percent(metrics.accuracy)} />
        <StatTile label={t("Precision")} value={percent(metrics.precision)} />
        <StatTile label={t("Recall")} value={percent(metrics.recall)} />
        <StatTile label={t("F1-score")} value={percent(metrics.f1_score)} />
        <StatTile label="AUC" value={metrics.auc} />
      </ul>

      <div className="admin-tables">
      <div className="card">
      <h3>{t("Confusion matrix")}</h3>
      <div className="table-scroll">
      <table aria-label={t("Confusion matrix")}>
        <thead>
          <tr><th></th><th>{t("Predicted: No CVD")}</th><th>{t("Predicted: CVD")}</th></tr>
        </thead>
        <tbody>
          <tr><th>{t("Actual: No CVD")}</th><td>{count(cm.true_negative)}</td><td>{count(cm.false_positive)}</td></tr>
          <tr><th>{t("Actual: CVD")}</th><td>{count(cm.false_negative)}</td><td>{count(cm.true_positive)}</td></tr>
        </tbody>
      </table>
      </div>
      </div>

      {metrics.risk_categories && (
        <div className="card">
          <h3>{t("Risk category check (test set)")}</h3>
          <div className="table-scroll">
          <table aria-label={t("Risk category check")}>
            <thead>
              <tr><th>{t("Category")}</th><th>{t("People")}</th><th>{t("Actually have CVD")}</th></tr>
            </thead>
            <tbody>
              {byRisk(metrics.risk_categories).map(([name, row]) => (
                <tr key={name}><td>{t(name)}</td><td>{count(row.people)}</td><td>{row.actual_cvd_percent.toFixed(1)}%</td></tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
      </div>

      <div className="card training">
        <h3>{t("Training")}</h3>
        <p>{t(training.method)}. {t("Cross-validation AUC")}: {training.best_cv_auc_mean}.</p>
        <ul className="params">
          {Object.entries(training.best_params).map(([name, value]) => (
            <li key={name}>{name}: {value}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

export default function AdminDashboardPage() {
  const [model, modelError] = useAdminData("/admin/metrics");
  const [stats, statsError] = useAdminData("/admin/stats");
  const [logs, logsError] = useAdminData("/admin/logs?limit=50");
  const [allLogs, setAllLogs] = useState(false);
  const shownLogs = logs ? (allLogs ? logs.logs : logs.logs.slice(0, LOG_PREVIEW)) : [];

  return (
    <>
      <PageHeader icon="chart" title={t("Model Performance")} lead={t("XGBoost results on the unseen test set, system usage and activity.")}>
        {model && <span className="chip">AUC {model.metrics.auc}</span>}
      </PageHeader>

      <section className="admin-section">
        <h2>{t("Model evaluation")}</h2>
        {modelError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(modelError)}</p>}
        {!model && !modelError && <Skeleton lines={5} />}
        {model && <Metrics metrics={model.metrics} training={model.training} />}
      </section>

      <section className="admin-section">
        <h2>{t("System usage")}</h2>
        {statsError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(statsError)}</p>}
        {stats && (
          <ul className="stats stats-6" aria-label={t("System usage")}>
            <StatTile label={t("Total users")} value={stats.total_users} />
            <StatTile label={t("Total assessments")} value={stats.total_assessments} />
            {byRisk(stats.risk_distribution).map(([name, total]) => (
              <StatTile key={name} label={t("{category} risk", { category: t(name) })} value={total} />
            ))}
            <StatTile label={t("LLM calls")} value={t("{ok} successful, {failed} failed", { ok: stats.llm_calls.success, failed: stats.llm_calls.failed })}
              tone={stats.llm_calls.failed > 0 ? "butter" : "sage"}>
              {stats.llm_calls.success}<span className="unit">{t("ok")}</span> {stats.llm_calls.failed}<span className="unit">{t("failed")}</span>
            </StatTile>
          </ul>
        )}
      </section>

      <section className="admin-section card">
        <h2>{t("Recent activity")}</h2>
        {logsError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(logsError)}</p>}
        {logs && logs.logs.length === 0 && <p>{t("No activity yet.")}</p>}
        {logs && logs.logs.length > 0 && (
          <div className="table-scroll">
          <table aria-label={t("Activity log")}>
            <thead>
              <tr><th>{t("Time")}</th><th>{t("Action")}</th><th>{t("User ID")}</th><th>{t("Description")}</th></tr>
            </thead>
            <tbody>
              {shownLogs.map((log) => (
                <tr key={log.log_id}>
                  <td>{formatDateTime(log.timestamp)}</td>
                  <td>{logAction(log.action)}</td>
                  <td>{log.user_id ?? "-"}</td>
                  <td>{logDescription(log.description)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        {logs && !allLogs && logs.logs.length > LOG_PREVIEW && (
          <button type="button" className="btn btn-light show-more" onClick={() => setAllLogs(true)}>{t("Show All {n}", { n: logs.logs.length })}</button>
        )}
      </section>
    </>
  );
}
