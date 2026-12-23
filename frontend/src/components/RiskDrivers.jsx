// "What's driving your risk": the top SHAP factors that raise the latest result (XAI on the dashboard).
import { Link } from "react-router";
import { bmiRange, displayValue } from "../format.js";
import "./RiskDrivers.css";
import Skeleton from "./Skeleton.jsx";

const UNITS = { age: "years", height: "cm", weight: "kg", bmi: "kg/m²", ap_hi: "mmHg", ap_lo: "mmHg" };
const SCALES = [5, 10, 20, 30, 50, 100];
const MAJOR = 1; // percentage points; anything smaller is drawn in calm blue

/** Bars run from 0 to 5 points, so a tiny effect stays a tiny bar. Only a bigger effect moves the scale up. */
export function barScale(biggest) {
  return SCALES.find((top) => biggest <= top) ?? 100;
}

/** "68 kg · BMI 21.5 (healthy range)", "178 cm", "Above normal". bmi is left out when BMI has its own row. */
function describe({ feature, value }, bmi, estimated) {
  const text = [displayValue(feature, value), UNITS[feature]].filter((part) => part !== undefined).join(" ");
  const mark = estimated.includes(feature) ? " (estimated)" : "";
  if (feature === "bmi") return `${text} (${bmiRange(value)})`;
  if (bmi && feature === "weight") {
    return `${text} · BMI ${Number(bmi).toFixed(1)} (${bmiRange(bmi)})`;
  }
  return text + mark;
}

/** Plain-language SHAP note. A native <details>, closed again by Escape or by clicking elsewhere. */
function HowCalculated() {
  return (
    <details className="how"
      onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.open = false; }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
      <summary>How It's Calculated</summary>
      <div className="how-note" tabIndex={-1}>
        The model starts from the average risk in its training data. Each of your answers then pushes your risk up or
        down. We measure every push with SHAP, a standard method for explaining AI predictions. This card shows the
        biggest pushes upward. They show what the model used, not a proven medical cause.
      </div>
    </details>
  );
}

/** result: the latest saved result with its SHAP values, null while it loads. SHAP effects are percentage points. */
export default function RiskDrivers({ predictionId, result, failed }) {
  const shap = result?.shap ?? [];
  const raising = shap.filter((item) => item.shap > 0).sort((a, b) => b.shap - a.shap);
  const drivers = raising.slice(0, 3);
  const bmi = drivers.some((item) => item.feature === "bmi") ? null : result?.inputs?.bmi;
  const scale = barScale((drivers[0]?.shap ?? 0) * 100);
  const major = raising.filter((item) => item.shap * 100 >= MAJOR).length;

  return (
    <section className="card drivers" aria-labelledby="drivers-heading">
      <div className="card-head">
        <h2 id="drivers-heading">What's driving your risk</h2>
        <HowCalculated />
      </div>
      {!result && !failed && <Skeleton cards={0} />}
      {failed && <p className="help">The explanation could not be loaded. Reload the page to try again.</p>}
      {result && shap.length === 0 && <p className="help">No explanation was saved for this result.</p>}
      {shap.length > 0 && drivers.length === 0 && <p className="help">No factor raised this estimate.</p>}
      {drivers.length > 0 && (
        <div>
          <p className="help">Biggest pushes up, in percentage points (pts).</p>
          <ol className="driver-list">
            {drivers.map((item) => (
              <li key={item.feature} className={item.shap * 100 >= MAJOR ? "" : "minor"}>
                <span className="driver-name">{item.label}
                  <small>{describe(item, bmi, result.estimated_fields ?? [])}</small></span>
                <span className="driver-effect">+{(item.shap * 100).toFixed(1)} pts</span>
                <span className="driver-bar" aria-hidden="true">
                  <span style={{ width: `${(item.shap * 100 / scale) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
          <p className="driver-axis" aria-hidden="true"><span>0</span><span>{scale / 2}</span><span>{scale} pts</span></p>
        </div>
      )}
      <div className="drivers-foot">
        {shap.length > 0 && (
          <p>{`${major || "No"} factor${major > 1 ? "s add" : " adds"} ${MAJOR} point or more`}</p>
        )}
        <Link className="drivers-link" to={`/result/${predictionId}`}>See Full Explanation</Link>
      </div>
    </section>
  );
}
