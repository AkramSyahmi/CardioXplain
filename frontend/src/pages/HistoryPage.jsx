// UC-600 View My History (Figure 3.32). Read-only.
import { useEffect, useState } from "react";
import { t } from "../i18n.jsx";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import HistoryTable from "../components/HistoryTable.jsx";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import RiskTrend from "../components/RiskTrend.jsx";
import { categoryClass } from "../components/RiskGauge.jsx";
import Skeleton from "../components/Skeleton.jsx";
import StatTile from "../components/StatTile.jsx";
import { averagePercent, formatDate } from "../format.js";
import "./HistoryPage.css";

const PREVIEW = 10; // older results are one click away

/** One result as a tile: its score, its category and its date. */
function ResultTile({ label, result }) {
  return (
    <StatTile label={label} value={`${result.risk_percent}%, ${t(result.risk_category)}`} note={formatDate(result.prediction_date)}>
      {result.risk_percent}<span className="unit">%</span>
      <span className={`chip ${categoryClass(result.risk_category)}`}>{t(result.risk_category)}</span>
    </StatTile>
  );
}

/** Four facts from the list the page already has. predictions: newest first, at least one. */
function Summary({ predictions }) {
  const percents = predictions.map((p) => p.risk_percent);
  const average = averagePercent(percents);
  const first = formatDate(predictions.at(-1).prediction_date);
  const last = formatDate(predictions[0].prediction_date);
  return (
    <ul className="stats" aria-label={t("Summary")}>
      <StatTile label={t("Total assessments")} value={predictions.length} note={first === last ? last : t("{first} to {last}", { first, last })} />
      <ResultTile label={t("Latest risk")} result={predictions[0]} />
      <ResultTile label={t("Lowest risk")} result={predictions[percents.indexOf(Math.min(...percents))]} />
      <StatTile label={t("Average risk")} value={`${average}%`} note={t("Across all your results")}>
        {average}<span className="unit">%</span>
      </StatTile>
    </ul>
  );
}

export default function HistoryPage() {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    apiRequest("/history").then(setHistory).catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <PageHeader icon="list" title={t("My History")} lead={t("Every assessment you have done, newest first.")}>
        {history && history.predictions.length > 0 && (
          <span className="chip history-count">{history.predictions.length === 1 ? t("1 assessment") : t("{n} assessments", { n: history.predictions.length })}</span>
        )}
        <Link className="btn btn-primary" to="/assessment">
          <span className="go go-light"><Icon name="plus" /></span>{t("New Assessment")}
        </Link>
      </PageHeader>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      {!history && !error && <Skeleton lines={6} />}
      {history && history.predictions.length === 0 && (
        <div className="empty">
          <p>{t(history.message)}</p>
          <p><Link className="btn btn-primary" to="/assessment">{t("New Assessment")}</Link></p>
        </div>
      )}
      {history && history.predictions.length > 0 && (
        <>
          {/* Desktop only: phones and tablets keep the table by itself (HistoryPage.css). */}
          <div className="history-overview">
            <Summary predictions={history.predictions} />
            <RiskTrend tall predictions={history.predictions} note={t("The line only joins separate assessments. A score can also change because you gave different answers or typical values were used, not only because your health changed.")} />
          </div>
          <section className="card history-list" aria-labelledby="history-heading">
            <h2 id="history-heading" className="card-title">{t("Assessment history")}</h2>
            {history.predictions.some((p) => p.older_model) && (
              <p className="help">{t("Some results were saved before the effect of smoking was added to the model. Their scores are kept as they were, so do not compare them directly with newer ones.")}</p>
            )}
            <HistoryTable predictions={showAll ? history.predictions : history.predictions.slice(0, PREVIEW)} latestId={history.predictions[0].prediction_id} />
            {!showAll && history.predictions.length > PREVIEW && (
              <button type="button" className="btn btn-light show-more" onClick={() => setShowAll(true)}>
                {t("Show All {n}", { n: history.predictions.length })}
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}
