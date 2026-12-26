// SHAP waterfall (UC-300): it starts at the model's baseline, each factor pushes up or down, and the pushes
// add up to the user's estimate. SHAP values are in probability terms, so they sum exactly (in percentage points).
import { useId, useState } from "react";
import { effectText, effectTone, effectWord, valueWithUnit } from "../format.js";
import { t } from "../i18n.jsx";
import Icon from "./Icon.jsx";
import "./ShapLedger.css";

const ICONS = {
  ap_hi: "pulse", ap_lo: "pulse", cholesterol: "drop", age: "clock", active: "run", bmi: "body",
  weight: "weight", height: "ruler", gluc: "tube", smoke: "smoke", alco: "wine", gender: "user",
};

const SHOWN = 5; // the biggest factors; the others share one row until "Show All"

const round2 = (x) => Math.round(x * 100) / 100;
const percent = (x) => Math.round(x * 100);

/** Running sums from the baseline, plus a zoomed scale (padded 3 points, rounded out to 5). */
export function ledgerRows(shap, riskScore) {
  const baseline = riskScore - shap.reduce((sum, item) => sum + item.shap, 0);
  let at = baseline;
  const rows = shap.map((item) => {
    const from = at;
    at += item.shap;
    return { ...item, from, to: at };
  });
  const points = [baseline, ...rows.map((row) => row.to)];
  const lo = Math.max(0, round2(Math.floor((Math.min(...points) - 0.03) / 0.05) * 0.05));
  const hi = Math.min(1, round2(Math.ceil((Math.max(...points) + 0.03) / 0.05) * 0.05));
  return { baseline, rows, scale: { lo, hi } };
}

/** The biggest factors first, then one row for the others. Its push is their sum, so the chart still adds up. */
function joinSmall(shap, estimated) {
  const sorted = [...shap].sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap));
  const rest = sorted.slice(SHOWN);
  return [...sorted.slice(0, SHOWN), { feature: "rest", rest, shap: rest.reduce((sum, item) => sum + item.shap, 0),
    estimated: rest.some((item) => estimated.includes(item.feature)) }];
}

/** Axis labels on round numbers: every 5, 10 or 20 points, so they never touch on a wide scale. */
function axisTicks({ lo, hi }) {
  const step = hi - lo > 0.45 ? 0.2 : hi - lo > 0.25 ? 0.1 : 0.05;
  const ticks = [];
  for (let x = Math.ceil(lo / step - 1e-9) * step; x <= hi + 1e-9; x += step) ticks.push(round2(x));
  return ticks;
}

// simulated: the values are a What-If scenario, not the user's own result.
// riskPercent: the backend's whole percent (rounded down), so the total always matches the gauge.
export default function ShapLedger({ shap, riskScore, riskPercent = percent(riskScore), estimated = [], simulated = false }) {
  const [all, setAll] = useState(false);
  const long = shap.length > SHOWN + 1; // one factor is never hidden behind a row of its own
  const { baseline, scale } = ledgerRows(shap, riskScore); // from every factor, so the scale stays put when the list opens
  const { rows } = ledgerRows(long && !all ? joinSmall(shap, estimated) : shap, riskScore);
  const pos = (x) => ((x - scale.lo) / (scale.hi - scale.lo)) * 100;
  const axis = axisTicks(scale);
  const grid = { "--grid-from": `${pos(axis[0])}%`, "--grid-step": `${pos(axis[1]) - pos(axis[0])}%` };
  const start = <span className="ledger-avg" style={{ left: `${pos(baseline)}%` }} />;
  const guide = useId();
  const smokingAdjusted = shap.some((item) => item.adjusted);

  return (
    <div className="ledger" style={grid}>
      <div className="ledger-guide">
        <p id={guide}>{t("How to read this chart")}</p>
        <ul aria-labelledby={guide}>
          <li><i className="avg" /><span>{t("Start at the dashed line ({base}%). It is the model's average for a sample of its training data, not the public.", { base: percent(baseline) })}</span></li>
          <li><i className="up" /><span>{t("Orange raises the estimate.")}</span></li>
          <li><i className="down" /><span>{t("Green lowers the estimate.")}</span></li>
        </ul>
        <p>{t("A longer bar has a bigger effect, in percentage points (pts). The last row is the final estimate.")}</p>
      </div>
      <ol className="ledger-rows">
        {rows.map((row) => {
          const word = effectWord(row.shap);
          const tone = effectTone(row.shap);
          return (
            <li key={row.feature} className={row.estimated || estimated.includes(row.feature) ? "ledger-row ledger-estimated" : "ledger-row"}>
              <span className="ledger-icon"><Icon name={ICONS[row.feature] ?? "dots"} /></span>
              <span className="ledger-name">
                {row.rest ? t("{n} smaller factors", { n: row.rest.length }) : t(row.label)}
                <small>
                  {row.rest ? t("Added together") : valueWithUnit(row.feature, row.value)}
                  {estimated.includes(row.feature) && <span className="est"> ({t("estimated")})</span>}
                  {row.estimated && <span className="est"> ({t("includes estimated values")})</span>}
                </small>
              </span>
              <span className="ledger-bar" aria-hidden="true">
                {start}
                <span className="ledger-link" style={{ left: `${pos(row.to)}%` }} />
                <span className={`ledger-seg ${tone}`} style={{
                  left: `${pos(Math.min(row.from, row.to))}%`,
                  width: `max(2px, ${(Math.abs(row.shap) / (scale.hi - scale.lo)) * 100}%)`,
                }} />
              </span>
              <span className={`ledger-effect ${tone}`}>
                {effectText(row.shap)}
                <span className="visually-hidden">{word}</span>
              </span>
            </li>
          );
        })}
        <li className="ledger-row ledger-total">
          <span className="ledger-icon"><Icon name="heart" /></span>
          <span className="ledger-name">{simulated ? t("Simulated estimate") : t("Your estimate")}<small>{t("baseline + all pushes")}</small></span>
          <span className="ledger-bar" aria-hidden="true">
            {start}
            <span className="ledger-you" data-label={simulated ? t("What if") : t("You")} style={{ left: `${pos(riskScore)}%` }} />
          </span>
          <span className="ledger-effect">{riskPercent}%</span>
        </li>
      </ol>
      <div className="ledger-axis" aria-hidden="true">
        <span className="ledger-axis-track">
          {axis.map((x) => <span key={x} style={{ left: `${pos(x)}%` }}>{percent(x)}%</span>)}
        </span>
      </div>
      {long && (
        <button type="button" className="btn-light ledger-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("Show Fewer Factors") : t("Show All {n} Factors", { n: shap.length })}
        </button>
      )}
      {smokingAdjusted && (
        <p className="ledger-note">
          {t("Smoking includes an extra effect measured in the Framingham Heart Study, because the main training data could not measure smoking well. Research shows smoking raises heart disease risk, more with each cigarette.")}
        </p>
      )}
    </div>
  );
}
