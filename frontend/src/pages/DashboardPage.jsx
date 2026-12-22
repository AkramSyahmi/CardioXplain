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
      <span>All results: average <b>{average}%</b>, lowest <b>{Math.min(...percents)}%</b></span>
    </p>
  );
}

/** The one number people come for, so it is the only dark tile: score, category in words, and where it sits on the scale. */
function LatestRisk({ predictions }) {
  const latest = predictions[0];
  const belowPeak = latest ? latest.risk_percent - Math.max(...predictions.map((p) => p.risk_percent)) : 0;
  return (
    <li className="stat stat-main">
      <span className="visually-hidden">Latest risk score: {latest ? `${latest.risk_percent}%` : "-"}</span>
      <span className="visually-hidden">Risk category: {latest ? latest.risk_category : "-"}</span>
      <span className="stat-label" aria-hidden="true">Latest risk score</span>
      <span className="stat-value" aria-hidden="true">
        <span>{latest ? <>{latest.risk_percent}<span className="unit">%</span></> : "-"}</span>
        {latest && <span className={`chip ${categoryClass(latest.risk_category)}`}>{latest.risk_category} risk</span>}
        {predictions.length > 1 && <span className="peak-pill">{pointsVersus(belowPeak, "peak")}</span>}
      </span>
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
    </li>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/history").then(setHistory).catch((err) => setError(err.message));
  }, []);

  const predictions = history?.predictions ?? [];
  const [latest, previous] = predictions; // newest first
  const oldest = predictions.at(-1);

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
      {!history && !error && <Skeleton tiles={3} lines={0} cards={0} />}

      {history && (
        <ul className="stats" aria-label="Summary">
          <LatestRisk predictions={predictions} />
          <StatTile label="Total assessments" value={predictions.length}
            note={previous ? `${formatDate(oldest.prediction_date)} to ${formatDate(latest.prediction_date)}`
              : latest ? "Do another later to see your trend" : "None yet"} />
          <StatTile label="Last assessment" value={latest ? formatDate(latest.prediction_date) : "-"}
            note={previous ? `${timeBetween(previous.prediction_date, latest.prediction_date)} after the one before`
              : latest ? "Your first assessment" : "None yet"}>
            <span className="stat-text">{latest ? formatDate(latest.prediction_date) : "-"}</span>
          </StatTile>
        </ul>
      )}

      {/* Two rows of two cards; both cards in a row have the same height. */}
      <div className="dash-cards">
        {latest && <RiskTrend predictions={predictions} />}
        {latest && <RiskDrivers predictionId={latest.prediction_id} />}
        <section className="card recent" aria-labelledby="recent-heading">
          <div className="card-head">
            <h2 id="recent-heading">Recent assessments</h2>
            {latest && <Link to="/history">View All</Link>}
          </div>
          {!history && !error && <Skeleton cards={0} lines={4} />}
          {history && !latest && <p>{history.message}</p>}
          {latest && <HistoryTable predictions={predictions.slice(0, 5)} />}
          {latest && <RecentSummary percents={predictions.map((p) => p.risk_percent)} />}
        </section>
        {latest && <TodayPlan />}
      </div>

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
