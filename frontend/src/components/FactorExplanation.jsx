// The SHAP explanation in two steps (CHANGES.md #115): the biggest factors as simple bars, then the full chart behind
// one button. The assessment result and the What-If simulator both use it, so they always read the same way.
import { useId } from "react";
import { rich, t } from "../i18n.jsx";
import { effectText, effectTone, effectWord, valueWithUnit } from "../format.js";
import Icon from "./Icon.jsx";
import { barScale } from "./RiskDrivers.jsx";
import ShapLedger from "./ShapLedger.jsx";
import "./FactorExplanation.css";

const SHOWN = 3; // of each direction

/** The biggest factors that raise and lower the estimate. An effect that rounds to 0.0 points is neither. */
export function mainFactors(shap) {
  const biggest = (tone) => shap.filter((item) => effectTone(item.shap) === tone)
    .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap)).slice(0, SHOWN);
  return { up: biggest("up"), down: biggest("down") };
}

/** Measurements that belong together but push this estimate in opposite directions, which looks odd without a word about it. */
function opposites(shap) {
  const of = (name) => shap.find((item) => item.feature === name);
  return [["weight", "bmi"], ["ap_hi", "ap_lo"]].map((pair) => pair.map(of))
    .filter(([a, b]) => a && b && [effectTone(a.shap), effectTone(b.shap)].sort().join() === "down,up");
}

/** Table of every factor's SHAP contribution. */
function ShapTable({ shap, estimated }) {
  return (
    // Scrolls inside its box on phones, like the other tables.
    <div className="table-scroll">
      <table aria-label={t("Factor contributions")}>
        <thead>
          <tr>
            <th>{t("Factor")}</th>
            <th>{t("Your value")}</th>
            <th>{t("Effect on estimate")}</th>
            <th>{t("Direction")}</th>
          </tr>
        </thead>
        <tbody>
          {shap.map((item) => (
            <tr key={item.feature}>
              <td>{t(item.label)}</td>
              <td>
                {valueWithUnit(item.feature, item.value)}
                {estimated.includes(item.feature) && <span className="est"> ({t("estimated")})</span>}
              </td>
              <td>{effectText(item.shap)}</td>
              <td>{effectWord(item.shap)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Side({ tone, title, none, items, scale, estimated }) {
  const id = useId();
  return (
    <div className={`main-side ${tone}`}>
      <p className="main-title" id={id}>{title}</p>
      {items.length === 0 ? <p className="help">{none}</p> : (
        <ol aria-labelledby={id}>
          {items.map((item) => (
            <li key={item.feature}>
              <span className="main-name">{t(item.label)}
                <small>{valueWithUnit(item.feature, item.value)}
                  {estimated.includes(item.feature) && <span className="est"> ({t("estimated")})</span>}</small></span>
              <span className="main-effect">{effectText(item.shap)}</span>
              <span className="main-bar" aria-hidden="true"><span style={{ width: `${(Math.abs(item.shap) * 100 / scale) * 100}%` }} /></span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** simulated: the values are a What-If scenario, not the user's own result. */
export default function FactorExplanation({ shap, riskScore, riskPercent, estimated = [], simulated = false }) {
  const { up, down } = mainFactors(shap);
  const shown = up.length + down.length;
  // One scale for both sides, so equal bars always mean equal effects.
  const scale = barScale(Math.max(0, ...[...up, ...down].map((item) => Math.abs(item.shap) * 100)));
  return (
    <>
      <div className="main-factors">
        <Side tone="up" title={simulated ? t("Factors that raised the simulated estimate") : t("Factors that raised your estimate")} none={t("No factor raises this estimate by 0.1 points or more.")}
          items={up} scale={scale} estimated={estimated} />
        <Side tone="down" title={simulated ? t("Factors that lowered the simulated estimate") : t("Factors that lowered your estimate")} none={t("No factor lowers this estimate by 0.1 points or more.")}
          items={down} scale={scale} estimated={estimated} />
      </div>
      <p className="main-note">
        {shown < shap.length ? t("These are {n} of the {total} factors the model used. Longer bars mean bigger effects, in percentage points (pts).", { n: shown, total: shap.length })
          : t("Longer bars mean bigger effects, in percentage points (pts).")}{" "}
        {rich("<strong>They show how the model made its estimate, not what causes heart disease.</strong>")}
      </p>
      {shap.some((item) => item.adjusted) && (
        <p className="main-note">
          {t("Smoking includes an extra effect measured in the Framingham Heart Study, because the main training data could not measure smoking well. Research shows smoking raises heart disease risk, more with each cigarette.")}
        </p>
      )}
      <details className="explore-ai">
        <summary>
          <span><b>{t("Explore the detailed AI explanation")}</b><small>{t("SHAP chart with all {n} factors, the starting point and the exact numbers", { n: shap.length })}</small></span>
          <Icon name="right" size={22} />
        </summary>
        <ShapLedger shap={shap} riskScore={riskScore} riskPercent={riskPercent} estimated={estimated} simulated={simulated} />
        {opposites(shap).map(([a, b]) => (
          <p className="main-note" key={a.feature}>
            {t("{first} and {second} push in opposite directions here. The model uses them as two separate values, so this describes only this estimate. It does not mean that either one causes or prevents heart disease.", { first: t(a.label), second: t(b.label) })}
          </p>
        ))}
        <details className="exact">
          <summary>{t("Show exact numbers")}</summary>
          <ShapTable shap={shap} estimated={estimated} />
        </details>
      </details>
    </>
  );
}
