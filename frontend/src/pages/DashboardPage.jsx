// User dashboard (Figure 3.27).
import { useEffect, useState } from "react";
import { rich, t } from "../i18n.jsx";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import ActionCards from "../components/ActionCards.jsx";
import HistoryTable from "../components/HistoryTable.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Icon from "../components/Icon.jsx";
import { categoryClass } from "../components/RiskGauge.jsx";
import RiskDrivers from "../components/RiskDrivers.jsx";
import RiskTrend from "../components/RiskTrend.jsx";
import StatTile from "../components/StatTile.jsx";
import TodayPlan from "../components/TodayPlan.jsx";
import { averagePercent, estimatedNames, formatDate, pointsVersus, timeBetween } from "../format.js";
import "./DashboardPage.css";
import Skeleton from "../components/Skeleton.jsx";

const QUICK_ACTIONS = [
  ["/assessment", "New Assessment", "plus", "sky", "Check your heart risk"],
  ["/simulator", "What-If Simulator", "gauge", "sage", "Try out healthier habits"],
  ["/plan", "Health Action Plan", "calendar", "butter", "Follow your daily tasks"],
  ["/navigator", "Care Navigator", "chat", "lavender", "Ask about your heart health"],
];

/** Line under the recent table. */
function RecentSummary({ percents }) {
  if (percents.length === 1) return <p className="recent-summary">{t("1 assessment so far")}</p>;
  return (
    <p className="recent-summary">
      <span>{t("Showing {shown} of {total}", { shown: Math.min(5, percents.length), total: percents.length })}</span>
      <span>{rich("All results: average <b>{average}%</b>, lowest <b>{lowest}%</b>, highest <b>{highest}%</b>", {
        average: averagePercent(percents), lowest: Math.min(...percents), highest: Math.max(...percents) })}</span>
    </p>
  );
}

/** The one number people come for, so it is the only dark tile: score, category in words, and where it sits on the scale. */
function LatestRisk({ latest, previous, estimated }) {
  return (
    <li className="stat stat-main">
      <span className="visually-hidden">{t("Latest risk score")}: {latest ? `${latest.risk_percent}%` : "-"}</span>
      <span className="visually-hidden">{t("Risk category")}: {latest ? t(latest.risk_category) : "-"}</span>
      <span className="stat-label" aria-hidden="true">{t("Latest risk score")}</span>
      <span className="stat-value" aria-hidden="true">
        <span>{latest ? <>{latest.risk_percent}<span className="unit">%</span></> : "-"}</span>
        {latest && <span className={`chip ${categoryClass(latest.risk_category)}`}>{t("{category} risk", { category: t(latest.risk_category) })}</span>}
        {previous && (
          <span className="compare-pill">{pointsVersus(latest.risk_percent - previous.risk_percent, "previous")}</span>
        )}
      </span>
      {!latest && <span className="stat-note">{t("No result yet. Do an assessment to see your risk score.")}</span>}
      {latest && (
        <span className="risk-scale" aria-hidden="true">
          <i className="scale-low" /><i className="scale-mod" /><i className="scale-high" />
          <b style={{ left: `${latest.risk_percent}%` }} />
        </span>
      )}
      {latest && (
        <span className="stat-note scale-labels">
          <span><b>{t("Low")}</b> <i>0–39%</i></span> <span><b>{t("Moderate")}</b> <i>40–69%</i></span> <span><b>{t("High")}</b> <i>70%+</i></span>
        </span>
      )}
      {estimated.length > 0 && (
        <span className="stat-note stat-estimated">
          <Icon name="alert" size={18} />
          <span>{rich("<b>Estimated inputs used.</b> Typical values stood in for {names}, so your real risk may be higher or lower.", { names: estimatedNames(estimated) })}</span>
        </span>
      )}
    </li>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState({}); // the latest result in full: { result } or { failed: true }

  useEffect(() => {
    apiRequest("/history").then(setHistory).catch((err) => setError(err.message));
  }, []);

  const predictions = history?.predictions ?? [];
  const [latest, previous] = predictions; // newest first
  const oldest = predictions.at(-1);
  const latestId = latest?.prediction_id;

  useEffect(() => {
    if (!latestId) return;
    apiRequest(`/history/${latestId}`).then((result) => setDetail({ result })).catch(() => setDetail({ failed: true }));
  }, [latestId]);

  return (
    <>
      <PageHeader icon="home" title={t("Dashboard")}
        lead={t("Welcome back, {name}! Here's your heart health at a glance.", { name: user.full_name.split(" ")[0] })}>
        <Link className="btn btn-primary" to="/assessment">
          <span className="go go-light"><Icon name="plus" /></span>{t("New Assessment")}
        </Link>
      </PageHeader>

      <p className="edu-note" role="note">
        <Icon name="alert" />
        <span>{t("For learning only. Your score is an estimate, so please see a doctor or clinic about any health concern.")}</span>
      </p>

      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      {!history && !error && <Skeleton tiles={3} cards={2} />}

      {/* Desktop reads top to bottom: the score and why, the trend beside today's plan, recent results, then what to do next.
          Phones show the same parts one under another (DashboardPage.css). */}
      <div className="dash">
        {history && (
          <ul className="stats" aria-label={t("Summary")}>
            <LatestRisk latest={latest} previous={previous} estimated={detail.result?.estimated_fields ?? []} />
            <StatTile label={t("Total assessments")} value={predictions.length}
              note={previous ? t("{first} to {last}", { first: formatDate(oldest.prediction_date), last: formatDate(latest.prediction_date) })
                : latest ? t("Do another later to see your trend") : t("None yet")} />
            <StatTile label={t("Last assessment")} value={latest ? formatDate(latest.prediction_date) : "-"}
              note={previous ? t("{time} after previous", { time: timeBetween(previous.prediction_date, latest.prediction_date) })
                : latest ? t("Your first assessment") : t("None yet")}>
              <span className="stat-text">{latest ? formatDate(latest.prediction_date) : "-"}</span>
            </StatTile>
          </ul>
        )}
        {latest && <RiskDrivers predictionId={latestId} result={detail.result} failed={detail.failed} />}
        {latest && <RiskTrend predictions={predictions} />}
        {latest && <TodayPlan />}
        {history && (
          <section className="card recent" aria-labelledby="recent-heading">
            <div className="card-head">
              <h2 id="recent-heading">{t("Recent assessments")}</h2>
              {latest && <Link to="/history">{t("View All")}</Link>}
            </div>
            {!latest && <p>{t(history.message)}</p>}
            {!latest && <Link className="btn btn-primary" to="/assessment">{t("New Assessment")}</Link>}
            {latest && <HistoryTable predictions={predictions.slice(0, 5)} />}
            {latest && <RecentSummary percents={predictions.map((p) => p.risk_percent)} />}
          </section>
        )}
        <section className="dash-actions" aria-labelledby="actions-heading">
          <h2 id="actions-heading">{t("Quick actions")}<span className="dash-tagline"><b>.</b> {t("Choose what to do next.")}</span></h2>
          <ActionCards items={QUICK_ACTIONS} />
        </section>
      </div>
    </>
  );
}
