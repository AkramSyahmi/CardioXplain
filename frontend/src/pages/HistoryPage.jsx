// UC-600 View My History (Figure 3.32). Read-only.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import HistoryTable from "../components/HistoryTable.jsx";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import RiskTrend from "../components/RiskTrend.jsx";
import Skeleton from "../components/Skeleton.jsx";
import "./HistoryPage.css";

const PREVIEW = 10; // older results are one click away

export default function HistoryPage() {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    apiRequest("/history").then(setHistory).catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <PageHeader icon="list" title="My History" lead="Every assessment you have done, newest first.">
        {history && history.predictions.length > 0 && (
          <span className="chip">{history.predictions.length} assessment{history.predictions.length === 1 ? "" : "s"}</span>
        )}
        <Link className="btn btn-primary" to="/assessment">
          <span className="go go-light"><Icon name="plus" /></span>New Assessment
        </Link>
      </PageHeader>
      {error && <p role="alert" className="form-error">{error}</p>}
      {!history && !error && <Skeleton lines={6} />}
      {history && history.predictions.length === 0 && (
        <>
          <p>{history.message}</p>
          <p><Link className="btn btn-primary" to="/assessment">New Assessment</Link></p>
        </>
      )}
      {history && history.predictions.length > 0 && (
        <div className="history-layout">
          <div className="card">
            <HistoryTable predictions={showAll ? history.predictions : history.predictions.slice(0, PREVIEW)} />
            {!showAll && history.predictions.length > PREVIEW && (
              <button type="button" className="btn btn-light show-more" onClick={() => setShowAll(true)}>
                Show all {history.predictions.length}
              </button>
            )}
          </div>
          <div className="history-side">
            <RiskTrend predictions={history.predictions} note="The line only joins separate assessments. A score can also
              change because you gave different answers or typical values were used, not only because your health changed." />
          </div>
        </div>
      )}
    </>
  );
}
