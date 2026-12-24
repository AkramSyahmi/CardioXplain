// UC-900 Monitor Model Performance (Figure 3.34).
import { useEffect, useRef, useState } from "react";
import { locale, t } from "../i18n.jsx";

const LOG_LIMIT = 50; // the newest rows the page asks for
const LOG_PREVIEW = 10; // phones and tablets: the rest are one click away
const LOG_PAGE = 5; // desktop: rows on one page
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import StatTile from "../components/StatTile.jsx";
import { formatDateTime, logAction, logDescription } from "../format.js";
import "./AdminPages.css";
import Skeleton from "../components/Skeleton.jsx";
import useMedia from "../useMedia.js";
import useChartsInView from "../useChartsInView.js";

const CATEGORY_ORDER = ["Low", "Moderate", "High"];
/** Risk categories always read Low, Moderate, High (the API sends them alphabetically). */
const byRisk = (categories) => Object.entries(categories)
  .sort(([a], [b]) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b));
const count = (value) => value.toLocaleString(locale()); // 13720 -> 13,720

const percent = (value) => `${(value * 100).toFixed(1)}%`;

/** Part of a total as a percentage. Every chart and percentage on this page is worked out from the API's own counts. */
const share = (part, total) => (total ? (part / total) * 100 : 0);
const CATEGORY_COLOUR = { Low: "var(--risk-low)", Moderate: "var(--risk-mod)", High: "var(--risk-high)" };

/** Loads one admin endpoint; each section shows its own error. */
function useAdminData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiRequest(path).then(setData).catch((err) => setError(err.message));
  }, [path]);
  return [data, error];
}

/** One count of the confusion matrix. Desktop adds its name and its share of the row, which also sets how blue the cell is. */
function MatrixCell({ value, name, rowTotal, desktop }) {
  if (!desktop) return <td>{count(value)}</td>;
  const part = share(value, rowTotal);
  return (
    <td style={{ "--share": `${part}%` }}>
      <b>{count(value)}</b>
      <span>{name}</span>
      <span>{part.toFixed(1)}%</span>
    </td>
  );
}

/** Desktop: AUC first, on the same dark card as a risk score, with the other four metrics beside it. */
function MetricCards({ metrics }) {
  const place = Math.min(Math.max((metrics.auc - 0.5) * 200, 0), 100); // 0.5 is guessing, 1 is perfect
  return (
    <ul className="stats model-stats" aria-label={t("Model metrics")}>
      <StatTile tone="auc" label="AUC" value={metrics.auc} note={(
        <>
          <span className="auc-scale" aria-hidden="true"><i style={{ width: `${place}%` }} /></span>
          <span className="auc-ends"><span>{t("0.5 = guessing")}</span><span>{t("1.0 = perfect")}</span></span>
          <span className="auc-text">{t("How often the model gives a person with CVD a higher score than a person without it.")}</span>
        </>
      )} />
      <StatTile label={t("Accuracy")} value={percent(metrics.accuracy)} note={t("Of all predictions, how many were correct.")} />
      <StatTile label={t("Precision")} value={percent(metrics.precision)} note={t("Of the people predicted to have CVD, how many have it.")} />
      <StatTile label={t("Recall")} value={percent(metrics.recall)} note={t("Of the people with CVD, how many the model found.")} />
      <StatTile label={t("F1-score")} value={percent(metrics.f1_score)} note={t("Precision and recall combined into one score.")} />
    </ul>
  );
}

function Metrics({ metrics, training, desktop }) {
  const cm = metrics.confusion_matrix;
  const without = cm.true_negative + cm.false_positive;
  const withCvd = cm.false_negative + cm.true_positive;
  const params = Object.entries(training.best_params);
  return (
    <>
      <p className="help">{t("Results on {n} unseen test records.", { n: count(metrics.test_rows) })}</p>
      {desktop ? <MetricCards metrics={metrics} /> : (
      <ul className="stats stats-5" aria-label={t("Model metrics")}>
        <StatTile label={t("Accuracy")} value={percent(metrics.accuracy)} />
        <StatTile label={t("Precision")} value={percent(metrics.precision)} />
        <StatTile label={t("Recall")} value={percent(metrics.recall)} />
        <StatTile label={t("F1-score")} value={percent(metrics.f1_score)} />
        <StatTile label="AUC" value={metrics.auc} />
      </ul>
      )}

      <div className="admin-tables">
      <div className="card">
      <h3>{t("Confusion matrix")}</h3>
      <div className="table-scroll">
      <table className="matrix" aria-label={t("Confusion matrix")}>
        <thead>
          <tr><th></th><th>{t("Predicted: No CVD")}</th><th>{t("Predicted: CVD")}</th></tr>
        </thead>
        <tbody>
          <tr><th>{t("Actual: No CVD")}</th>
            <MatrixCell value={cm.true_negative} name={t("True negative")} rowTotal={without} desktop={desktop} />
            <MatrixCell value={cm.false_positive} name={t("False positive")} rowTotal={without} desktop={desktop} /></tr>
          <tr><th>{t("Actual: CVD")}</th>
            <MatrixCell value={cm.false_negative} name={t("False negative")} rowTotal={withCvd} desktop={desktop} />
            <MatrixCell value={cm.true_positive} name={t("True positive")} rowTotal={withCvd} desktop={desktop} /></tr>
        </tbody>
      </table>
      </div>
      {desktop && <p className="help">{t("Percentages are shares of the row. A darker cell is a larger share.")}</p>}
      </div>

      {metrics.risk_categories && (
        <div className="card">
          <h3>{t("Risk category check (test set)")}</h3>
          <div className="table-scroll">
          <table className="prevalence" aria-label={t("Risk category check")}>
            <thead>
              <tr><th>{t("Category")}</th><th>{t("People")}</th><th>{t("Actually have CVD")}</th></tr>
            </thead>
            <tbody>
              {byRisk(metrics.risk_categories).map(([name, row]) => (
                <tr key={name}><td>{t(name)}</td><td>{count(row.people)}</td><td>
                  {desktop && <span className="bar" aria-hidden="true"><i style={{ width: `${row.actual_cvd_percent}%`, background: CATEGORY_COLOUR[name] }} /></span>}
                  {row.actual_cvd_percent.toFixed(1)}%
                </td></tr>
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
        {desktop ? (
          <details>
            <summary>{t("Hyperparameters ({n})", { n: params.length })}</summary>
            <dl className="param-grid">
              {params.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
          </details>
        ) : (
        <ul className="params">
          {params.map(([name, value]) => (
            <li key={name}>{name}: {value}</li>
          ))}
        </ul>
        )}
      </div>
    </>
  );
}

/** Assessments by risk category. The list beside the ring gives the same numbers in words. */
function RiskDonut({ distribution }) {
  const rows = byRisk(distribution);
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  const gap = rows.filter(([, n]) => n > 0).length > 1 ? 1 : 0;
  return (
    <div className="donut-row linked">
      <div className="donut" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle className="donut-track" cx="50" cy="50" r="42" />
          {rows.map(([name, n], i) => {
            const before = rows.slice(0, i).reduce((sum, [, m]) => sum + m, 0);
            return n > 0 && (
              <circle key={name} data-part={i} cx="50" cy="50" r="42" pathLength="100" stroke={CATEGORY_COLOUR[name]}
                strokeDasharray={`${Math.max(share(n, total) - gap, 0.5)} 100`} strokeDashoffset={-share(before, total)} />
            );
          })}
        </svg>
        <span><b>{count(total)}</b>{t("assessments")}</span>
      </div>
      <ul className="donut-key">
        {rows.map(([name, n], i) => (
          <li key={name} data-part={i}>
            <i style={{ background: CATEGORY_COLOUR[name] }} aria-hidden="true" />
            <span>{t(name)}</span>
            <b>{count(n)}</b>
            <span>{share(n, total).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Desktop: the same counts as the six tiles, in three groups. */
function Usage({ stats }) {
  const { success, failed } = stats.llm_calls;
  const calls = success + failed;
  const rate = calls ? Math.floor((success * 1000) / calls) / 10 : 0; // rounded down, so one failure never shows 100%
  return (
    <div className="usage">
      <div className="card">
        <h3>{t("Totals")}</h3>
        <dl className="usage-counts">
          <div><dt>{t("Total users")}</dt><dd>{count(stats.total_users)}</dd></div>
          <div><dt>{t("Total assessments")}</dt><dd>{count(stats.total_assessments)}</dd></div>
        </dl>
      </div>
      <div className="card">
        <h3>{t("Risk distribution")}</h3>
        <RiskDonut distribution={stats.risk_distribution} />
      </div>
      <div className="card reliability linked">
        <h3>{t("LLM reliability")}</h3>
        {calls ? <p><b>{rate.toFixed(1)}%</b> {t("of LLM calls succeeded")}</p> : <p>{t("No LLM calls yet.")}</p>}
        <span className="bar split" aria-hidden="true">
          {success > 0 && <i data-part="0" style={{ flexGrow: success }} />}
          {failed > 0 && <i data-part="1" className="is-failed" style={{ flexGrow: failed }} />}
        </span>
        <dl>
          <div data-part="0"><dt>{t("Successful")}</dt><dd>{count(success)}</dd></div>
          <div data-part="1" className="is-failed"><dt>{t("Failed")}</dt><dd>{count(failed)}</dd></div>
        </dl>
      </div>
    </div>
  );
}

/** Desktop: which records are shown, and round buttons to the newer and older ones. */
function Pager({ start, total, onMove }) {
  const values = { from: start + 1, to: Math.min(start + LOG_PAGE, total), total };
  const button = (label, icon, next) => {
    const end = next < 0 || next >= total;
    // aria-disabled, not disabled: the button keeps the keyboard focus on the first and last page.
    return <button type="button" className="btn-light" aria-label={label} title={label} aria-disabled={end} onClick={() => !end && onMove(next)}><Icon name={icon} size={18} /></button>;
  };
  return (
    <nav className="pager" aria-label={t("Activity log pages")}>
      <p role="status">{total < LOG_LIMIT ? t("{from}–{to} of {total}", values) : t("{from}–{to} of the latest {total}", values)}</p>
      {total > LOG_PAGE && button(t("Previous page"), "left", start - LOG_PAGE)}
      {total > LOG_PAGE && button(t("Next page"), "right", start + LOG_PAGE)}
    </nav>
  );
}

export default function AdminDashboardPage() {
  const desktop = useMedia("(min-width: 1101px)");
  const [model, modelError] = useAdminData("/admin/metrics");
  const [stats, statsError] = useAdminData("/admin/stats");
  const [logs, logsError] = useAdminData(`/admin/logs?limit=${LOG_LIMIT}`);
  const [allLogs, setAllLogs] = useState(false);
  const page = useRef(null);
  useChartsInView(page, desktop && Boolean(model || stats), [model, stats]);
  const [log, setLog] = useState({ start: 0, way: "" }); // way: the side a new page comes from
  const total = logs?.logs.length ?? 0;
  const shownLogs = !logs ? [] : desktop ? logs.logs.slice(log.start, log.start + LOG_PAGE) : allLogs ? logs.logs : logs.logs.slice(0, LOG_PREVIEW);

  return (
    <>
      <PageHeader icon="chart" title={t("Model Performance")} lead={t("XGBoost results on the unseen test set, system usage and activity.")}>
        {model && !desktop && <span className="chip">AUC {model.metrics.auc}</span>}
      </PageHeader>

      <section className="admin-section" ref={page}>
        <h2>{t("Model evaluation")}</h2>
        {modelError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(modelError)}</p>}
        {!model && !modelError && <Skeleton lines={5} />}
        {model && <Metrics metrics={model.metrics} training={model.training} desktop={desktop} />}
      </section>

      <section className="admin-section">
        <h2>{t("System usage")}</h2>
        {statsError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(statsError)}</p>}
        {desktop && !stats && !statsError && <Skeleton lines={5} />}
        {stats && desktop && <Usage stats={stats} />}
        {stats && !desktop && (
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
        {desktop && !logs && !logsError && <Skeleton cards={0} lines={5} />}
        {logs && logs.logs.length === 0 && <p>{t("No activity yet.")}</p>}
        {logs && logs.logs.length > 0 && (
          <div className={total > LOG_PAGE ? "table-scroll log-box" : "table-scroll"}>
          <table className="log-table" aria-label={t("Activity log")}>
            <thead>
              <tr><th>{t("Time")}</th><th>{t("Action")}</th><th>{t("User ID")}</th><th>{t("Description")}</th></tr>
            </thead>
            <tbody key={log.start} className={log.way}>
              {shownLogs.map((row) => (
                <tr key={row.log_id}>
                  <td>{formatDateTime(row.timestamp)}</td>
                  <td>{logAction(row.action)}</td>
                  <td>{row.user_id ?? (desktop ? "—" : "-")}</td>
                  <td>{logDescription(row.description) || (desktop && "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        {desktop && total > 0 && (
          <Pager start={log.start} total={total} onMove={(start) => setLog({ start, way: start > log.start ? "from-right" : "from-left" })} />
        )}
        {!desktop && !allLogs && total > LOG_PREVIEW && (
          <button type="button" className="btn btn-light show-more" onClick={() => setAllLogs(true)}>{t("Show All {n}", { n: total })}</button>
        )}
      </section>
    </>
  );
}
