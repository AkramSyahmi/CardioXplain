// "What's driving your risk": the top SHAP factors that raise the latest result (XAI on the dashboard).
import { Link } from "react-router";
import { t } from "../i18n.jsx";
import { bmiRange, valueWithUnit } from "../format.js";
import "./RiskDrivers.css";
import Skeleton from "./Skeleton.jsx";

const SCALES = [5, 10, 20, 30, 50, 100];
const MAJOR = 1; // percentage points; anything smaller is drawn in calm blue

/** Bars run from 0 to 5 points, so a tiny effect stays a tiny bar. Only a bigger effect moves the scale up. */
export function barScale(biggest) {
  return SCALES.find((top) => biggest <= top) ?? 100;
}

/** "68 kg · BMI 21.5 (healthy range)", "178 cm", "Above normal". bmi is left out when BMI has its own row. */
function describe({ feature, value }, bmi, estimated) {
  const text = valueWithUnit(feature, value);
  const mark = estimated.includes(feature) ? ` (${t("estimated")})` : "";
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
      <summary>{t("How It's Calculated")}</summary>
      <div className="how-note" tabIndex={-1}>
        {t("The model starts from the average estimate for a sample of its training data, not the public. Each of your answers then pushes the estimate up or down. We measure every push with SHAP, a standard method for explaining AI predictions. This card shows the biggest pushes upward. They show what the model used, not a proven medical cause.")}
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
        <h2 id="drivers-heading">{t("What's driving your risk")}</h2>
        <HowCalculated />
      </div>
      {!result && !failed && <Skeleton cards={0} />}
      {failed && <p className="help">{t("The explanation could not be loaded. Reload the page to try again.")}</p>}
      {result && shap.length === 0 && <p className="help">{t("No explanation was saved for this result.")}</p>}
      {shap.length > 0 && drivers.length === 0 && <p className="help">{t("No factor raised this estimate.")}</p>}
      {drivers.length > 0 && (
        <div>
          <p className="help">{t("Biggest pushes up, in percentage points (pts).")}</p>
          <ol className="driver-list">
            {drivers.map((item) => (
              <li key={item.feature} className={item.shap * 100 >= MAJOR ? "" : "minor"}>
                <span className="driver-name">{t(item.label)}
                  <small>{describe(item, bmi, result.estimated_fields ?? [])}</small></span>
                <span className="driver-effect">{t("{points} pts", { points: `+${(item.shap * 100).toFixed(1)}` })}</span>
                <span className="driver-bar" aria-hidden="true">
                  <span style={{ width: `${(item.shap * 100 / scale) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
          <p className="driver-axis" aria-hidden="true"><span>0</span><span>{scale / 2}</span><span>{t("{points} pts", { points: scale })}</span></p>
        </div>
      )}
      <div className="drivers-foot">
        {shap.length > 0 && (
          <p>{major === 0 ? t("No factor adds 1 point or more") : major === 1 ? t("1 factor adds 1 point or more") : t("{n} factors add 1 point or more", { n: major })}</p>
        )}
        <Link className="drivers-link" to={`/result/${predictionId}`}>{t("See Full Explanation")}</Link>
      </div>
    </section>
  );
}
