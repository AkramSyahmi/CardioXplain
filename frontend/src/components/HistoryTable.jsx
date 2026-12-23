import { Link } from "react-router";
import { formatDateTime } from "../format.js";
import { categoryClass } from "./RiskGauge.jsx";

/** Past assessments with a View link each (dashboard and history page). Read-only (UC-600). */
export default function HistoryTable({ predictions }) {
  return (
    // Wide tables scroll inside their box on phones, never the whole page.
    <div className="table-scroll">
    <table className="history-table">
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Risk score</th>
          <th scope="col">Category</th>
          <th scope="col">Details</th>
        </tr>
      </thead>
      <tbody>
        {predictions.map((p) => (
          <tr key={p.prediction_id}>
            <td>{formatDateTime(p.prediction_date)}</td>
            <td>{p.risk_percent}%</td>
            <td><span className={`chip ${categoryClass(p.risk_category)}`}>{p.risk_category}</span></td>
            <td>
              <Link to={`/result/${p.prediction_id}`}>
                View <span className="visually-hidden">result of {formatDateTime(p.prediction_date)}</span>
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
