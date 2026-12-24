// SHAP waterfall (UC-300): it starts at the model's baseline, each factor pushes up or down, and the pushes
// add up to the user's estimate. SHAP values are in probability terms, so they sum exactly (in percentage points).
import { effectText, effectTone, effectWord, valueWithUnit } from "../format.js";
import { t } from "../i18n.jsx";
import Icon from "./Icon.jsx";
import "./ShapLedger.css";

const ICONS = {
  ap_hi: "pulse", ap_lo: "pulse", cholesterol: "drop", age: "clock", active: "run", bmi: "body",
  weight: "weight", height: "ruler", gluc: "tube", smoke: "smoke", alco: "wine", gender: "user",
};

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
  const { baseline, rows, scale } = ledgerRows(shap, riskScore);
  const pos = (x) => ((x - scale.lo) / (scale.hi - scale.lo)) * 100;
  const axis = axisTicks(scale);
  const grid = { "--grid-from": `${pos(axis[0])}%`, "--grid-step": `${pos(axis[1]) - pos(axis[0])}%` };
  const start = <span className="ledger-avg" style={{ left: `${pos(baseline)}%` }} />;
  const smokingAdjusted = shap.some((item) => item.adjusted);

  return (
    <div className="ledger" style={grid}>
      <p className="ledger-intro">
        {t("The chart starts at the model baseline ({base}%), the average estimate for a sample of its training data, not the public. Each factor then moves it up or down in percentage points (pts), to {end}.", {
          base: percent(baseline), end: simulated ? t("the simulated {percent}%", { percent: riskPercent }) : t("your {percent}%", { percent: riskPercent }) })}
      </p>
      <ol className="ledger-rows">
        {rows.map((row) => {
          const word = effectWord(row.shap);
          const tone = effectTone(row.shap);
          return (
            <li key={row.feature} className={estimated.includes(row.feature) ? "ledger-row ledger-estimated" : "ledger-row"}>
              <span className="ledger-icon"><Icon name={ICONS[row.feature] ?? "dots"} /></span>
              <span className="ledger-name">
                {t(row.label)}
                <small>
                  {valueWithUnit(row.feature, row.value)}
                  {estimated.includes(row.feature) && <span className="est"> ({t("estimated")})</span>}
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
      <p className="ledger-legend" aria-hidden="true">
        <span><i className="up" />{t("Raises the estimate")}</span>
        <span><i className="down" />{t("Lowers the estimate")}</span>
        <span><i className="avg" />{t("Model baseline")} ({percent(baseline)}%)</span>
      </p>
      {smokingAdjusted && (
        <p className="ledger-note">
          {t("Smoking includes an extra effect measured in the Framingham Heart Study, because the main training data could not measure smoking well. Research shows smoking raises heart disease risk, more with each cigarette.")}
        </p>
      )}
    </div>
  );
}
