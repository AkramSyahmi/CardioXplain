// UC-200 result page. Uses the result passed from the form, or loads it again after a refresh.
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ResultView from "../components/ResultView.jsx";
import { formatDateTime } from "../format.js";
import Skeleton from "../components/Skeleton.jsx";

export default function ResultPage() {
  const { id } = useParams();
  const passed = useLocation().state?.result;
  const fromForm = passed?.prediction_id === Number(id);
  const [result, setResult] = useState(fromForm ? passed : null);
  const [error, setError] = useState("");

  useEffect(() => {
    // The form's result is shown at once. It has no date, so the saved record adds it; if that fails the page still works.
    let current = true;
    apiRequest(`/history/${id}`)
      .then((saved) => current && setResult(fromForm ? { ...passed, prediction_date: saved.prediction_date } : saved))
      .catch((err) => current && !fromForm && setError(err.message));
    return () => { current = false; };
  }, [id, fromForm, passed]);

  return (
    <>
      <PageHeader icon="heart" title="Assessment Result"
        lead={<><Link to="/history">My History</Link> › Assessment #{id}
          {result?.prediction_date && <> · {formatDateTime(result.prediction_date)}</>}</>} />
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{error}</p>}
      {!result && !error && <Skeleton cards={2} lines={5} />}
      {result && <ResultView result={result} />}
    </>
  );
}
