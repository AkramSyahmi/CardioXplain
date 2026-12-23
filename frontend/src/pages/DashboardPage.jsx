// User dashboard (Figure 3.27).
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import HistoryTable from "../components/HistoryTable.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Icon from "../components/Icon.jsx";
import { categoryClass } from "../components/RiskGauge.jsx";
import RiskDrivers from "../components/RiskDrivers.jsx";
import RiskTrend from "../components/RiskTrend.jsx";
import StatTile from "../components/StatTile.jsx";
import TodayPlan from "../components/TodayPlan.jsx";
import { formatDate, pointsVersus, timeBetween } from "../format.js";
import "./DashboardPage.css";
import Skeleton from "../components/Skeleton.jsx";

const QUICK_ACTIONS = [
  ["/assessment", "New Assessment", "plus", "sky", "Check your heart risk"],
  ["/simulator", "What-If Simulator", "gauge", "sage", "Try out healthier habits"],
  ["/plan", "Health Action Plan", "calendar", "butter", "Follow your daily tasks"],
  ["/navigator", "Care Navigator", "chat", "lavender", "Ask about your heart health"],
];

/** Line under the recent table. The average is rounded down like every other risk percent (CHANGES.md #27). */
function RecentSummary({ percents }) {
  if (percents.length === 1) return <p className="recent-summary">1 assessment so far</p>;
  const average = Math.floor(percents.reduce((sum, p) => sum + p, 0) / percents.length);
  return (
    <p className="recent-summary">
      <span>Showing {Math.min(5, percents.length)} of {percents.length}</span>
      <span>All results: average <b>{average}%</b>, lowest <b>{Math.min(...percents)}%</b>, highest <b>{Math.max(...percents)}%</b></span>
    </p>
  );
}

/** "blood pressure, cholesterol and glucose": the measurements the user did not know (saved with the result). */
function estimatedNames(fields) {
  const names = [["ap_", "blood pressure"], ["cholesterol", "cholesterol"], ["gluc", "glucose"]]
    .filter(([start]) => fields.some((field) => field.startsWith(start))).map(([, name]) => name);
  return names.join(", ").replace(/, ([^,]*)$/, " and $1");
}

/** The one number people come for, so it is the only dark tile: score, category in words, and where it sits on the scale. */
function LatestRisk({ latest, previous, estimated }) {
  return (
    <li className="stat stat-main">
      <span className="visually-hidden">Latest risk score: {latest ? `${latest.risk_percent}%` : "-"}</span>
      <span className="visually-hidden">Risk category: {latest ? latest.risk_category : "-"}</span>
      <span className="stat-label" aria-hidden="true">Latest risk score</span>
      <span className="stat-value" aria-hidden="true">
        <span>{latest ? <>{latest.risk_percent}<span className="unit">%</span></> : "-"}</span>
        {latest && <span className={`chip ${categoryClass(latest.risk_category)}`}>{latest.risk_category} risk</span>}
        {previous && (
          <span className="compare-pill">{pointsVersus(latest.risk_percent - previous.risk_percent, "previous")}</span>
        )}
      </span>
      {!latest && <span className="stat-note">No result yet. Do an assessment to see your risk score.</span>}
      {latest && (
        <span className="risk-scale" aria-hidden="true">
          <i className="scale-low" /><i className="scale-mod" /><i className="scale-high" />
          <b style={{ left: `${latest.risk_percent}%` }} />
        </span>
      )}
      {latest && (
        <span className="stat-note scale-labels">
          <span><b>Low</b> <i>0–39%</i></span> <span><b>Moderate</b> <i>40–69%</i></span> <span><b>High</b> <i>70%+</i></span>
        </span>
      )}
      {estimated.length > 0 && (
        <span className="stat-note stat-estimated">
          <Icon name="alert" size={18} />
          <span><b>Estimated inputs used.</b> Typical values stood in for {estimatedNames(estimated)}, so your real risk may be higher or lower.</span>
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
      <PageHeader icon="home" title="Dashboard"
        lead={`Welcome back, ${user.full_name.split(" ")[0]}! Here's your heart health at a glance.`}>
        <Link className="btn btn-primary" to="/assessment">
          <span className="go go-light"><Icon name="plus" /></span>New Assessment
        </Link>
      </PageHeader>

      <p className="edu-note" role="note">
        <Icon name="alert" />
        <span>For learning only. Your score is an estimate, so please see a doctor or clinic about any health concern.</span>
      </p>

      {error && <p role="alert">{error}</p>}
      {!history && !error && <Skeleton tiles={3} cards={2} />}

      {history && (
        <ul className="stats" aria-label="Summary">
          <LatestRisk latest={latest} previous={previous} estimated={detail.result?.estimated_fields ?? []} />
          <StatTile label="Total assessments" value={predictions.length}
            note={previous ? `${formatDate(oldest.prediction_date)} to ${formatDate(latest.prediction_date)}`
              : latest ? "Do another later to see your trend" : "None yet"} />
          <StatTile label="Last assessment" value={latest ? formatDate(latest.prediction_date) : "-"}
            note={previous ? `${timeBetween(previous.prediction_date, latest.prediction_date)} after previous`
              : latest ? "Your first assessment" : "None yet"}>
            <span className="stat-text">{latest ? formatDate(latest.prediction_date) : "-"}</span>
          </StatTile>
        </ul>
      )}

      {/* Two rows of two cards; both cards in a row have the same height. */}
      {history && <div className="dash-cards">
        {latest && <RiskTrend predictions={predictions} />}
        {latest && <RiskDrivers predictionId={latestId} result={detail.result} failed={detail.failed} />}
        <section className="card recent" aria-labelledby="recent-heading">
          <div className="card-head">
            <h2 id="recent-heading">Recent assessments</h2>
            {latest && <Link to="/history">View All</Link>}
          </div>
          {!latest && <p>{history.message}</p>}
          {!latest && <Link className="btn btn-primary" to="/assessment">New Assessment</Link>}
          {latest && <HistoryTable predictions={predictions.slice(0, 5)} />}
          {latest && <RecentSummary percents={predictions.map((p) => p.risk_percent)} />}
        </section>
        {latest && <TodayPlan />}
      </div>}

      <section className="dash-actions" aria-labelledby="actions-heading">
        <h2 id="actions-heading">Quick actions</h2>
        <ul className="actions">
          {QUICK_ACTIONS.map(([to, label, icon, tone, about]) => (
            <li key={to}>
              <Link className={`action action-${tone}`} to={to}>
                <span className="action-icon"><Icon name={icon} /></span>
                <span>{label} <small>{about}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
