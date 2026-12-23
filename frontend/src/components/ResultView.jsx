// Risk result: score, SHAP explanation (UC-300), LLM narrative (UC-400). Figure 3.29.
import Markdown from "react-markdown";
import { Link } from "react-router";
import { effectText, effectWord, valueWithUnit } from "../format.js";
import Icon from "./Icon.jsx";
import RiskGauge from "./RiskGauge.jsx";
import ShapLedger from "./ShapLedger.jsx";
import "./ResultView.css";

// Typical values the backend uses for "I don't know" (CHANGES.md #23).
function typicalValues(estimated) {
  const parts = [];
  if (estimated.includes("ap_hi") || estimated.includes("ap_lo")) parts.push("blood pressure 120/80 mmHg");
  if (estimated.includes("cholesterol")) parts.push("cholesterol Normal");
  if (estimated.includes("gluc")) parts.push("glucose Normal");
  return parts.join(", ");
}

// Ages in the training data. The form accepts 18 to 100 (CHANGES.md #30).
const TRAINED_AGES = [30, 65];

/** What limits this result, next to the score it limits. */
function Limits({ estimated, age }) {
  return (
    <>
      {estimated.length > 0 && (
        <p role="note" className="estimate">
          <Icon name="alert" />
          <span>
            <strong>Estimated result.</strong> Typical values stood in for what you did not know: {typicalValues(estimated)}.
            Your real risk may be higher or lower. Get these checked at a clinic or pharmacy, then do a new assessment.
          </span>
        </p>
      )}
      {(age < TRAINED_AGES[0] || age > TRAINED_AGES[1]) && (
        <p role="note" className="estimate">
          <Icon name="alert" />
          <span>
            <strong>Less reliable at your age.</strong> The model learned from people aged {TRAINED_AGES.join(" to ")}, and
            you entered {age}.
          </span>
        </p>
      )}
    </>
  );
}

/** Lifestyle amounts (CHANGES.md #24, #29); old results saved without amounts show nothing here. */
function LifestyleNote({ inputs }) {
  if (inputs.cigarettes_per_day == null) return null;
  return (
    <p className="lifestyle">
      {inputs.drinks_per_week != null && <>Alcohol: {inputs.drinks_per_week} drinks per week.<br /></>}
      <small>Cigarettes per day change the score. For alcohol the model uses only Yes or No, and for exercise only
        whether you reach 150 minutes a week. Your amounts also personalise the written advice.</small>
    </p>
  );
}

/** The biggest push each way, before the full chart. Only from the saved SHAP values. */
function MainPushes({ shap, estimated }) {
  const biggest = (sign) => shap.filter((item) => item.shap * sign > 0 && effectWord(item.shap) !== "No effect")
    .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap))[0];
  const line = (name, item) => item && (
    <li>
      {name}: <b>{item.label}</b> ({valueWithUnit(item.feature, item.value)}
      {estimated.includes(item.feature) && ", estimated"}), {effectText(item.shap)}
    </li>
  );
  return <ul className="main-pushes">{line("Biggest push up", biggest(1))}{line("Biggest push down", biggest(-1))}</ul>;
}

/** Table of every factor's SHAP contribution (also used by the What-If simulator). */
export function ShapTable({ shap, estimated = [] }) {
  return (
    // Scrolls inside its box on phones, like the other tables.
    <div className="table-scroll">
    <table aria-label="Factor contributions">
      <thead>
        <tr>
          <th>Factor</th>
          <th>Your value</th>
          <th>Effect on estimate</th>
          <th>Direction</th>
        </tr>
      </thead>
      <tbody>
        {shap.map((item) => (
          <tr key={item.feature}>
            <td>{item.label}</td>
            <td>
              {valueWithUnit(item.feature, item.value)}
              {estimated.includes(item.feature) && " (estimated)"}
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

/** Big-number tiles for the inputs people can act on. */
function InputTiles({ inputs, estimated }) {
  const bpEstimated = estimated.includes("ap_hi") || estimated.includes("ap_lo");
  const minutes = inputs.activity_minutes;
  return (
    <div className="tiles">
      <div className={bpEstimated ? "tile tile-estimated" : "tile"}>
        <p className="tile-top"><span>Blood pressure</span><span className="tile-icon"><Icon name="pulse" /></span></p>
        <p className="big-num">{inputs.ap_hi}<span className="unit">/{inputs.ap_lo} mmHg</span></p>
        <p className="tile-sub">{bpEstimated ? "Estimated value" : "Entered by you"}</p>
      </div>
      <div className="tile">
        <p className="tile-top"><span>Exercise</span><span className="tile-icon"><Icon name="run" /></span></p>
        {minutes != null ? (
          <>
            <p className="big-num">{minutes}<span className="unit">min a week</span></p>
            <span className="meter" aria-hidden="true">
              {Array.from({ length: 15 }, (_, i) => <span key={i} className={i < Math.floor(minutes / 10) ? "on" : ""} />)}
            </span>
            <p className="tile-sub">WHO guideline: 150</p>
          </>
        ) : (
          <p className="big-num">{inputs.active ? "Active" : "Not active"}</p>
        )}
      </div>
      <div className="tile">
        <p className="tile-top"><span>BMI</span><span className="tile-icon"><Icon name="body" /></span></p>
        <p className="big-num">{Number(inputs.bmi).toFixed(1)}</p>
        <p className="tile-sub">From {inputs.weight} kg, {inputs.height} cm</p>
      </div>
      <div className="tile">
        <p className="tile-top"><span>Smoking</span><span className="tile-icon"><Icon name="smoke" /></span></p>
        {inputs.cigarettes_per_day != null ? (
          <p className="big-num">{inputs.cigarettes_per_day}<span className="unit">cigarettes a day</span></p>
        ) : (
          <p className="big-num">{inputs.smoke ? "Yes" : "No"}</p>
        )}
        <p className="tile-sub">Entered by you</p>
      </div>
    </div>
  );
}

const EXPLORE = [
  ["/simulator", "What-If Lifestyle Simulator", "See how lifestyle changes move the estimate"],
  ["/plan", "View Health Action Plan", "Daily tasks based on your result"],
  ["/navigator", "Ask the Care Navigator", "Questions about heart health"],
  ["/history", "View All History", "Every assessment you have done"],
];

export default function ResultView({ result }) {
  const estimated = result.estimated_fields ?? [];
  return (
    <div className="result">
      <div className="result-col">
        <section className="card card-dark risk-card" aria-labelledby="risk-heading">
          <h2 id="risk-heading" className="card-title"><span className="title-icon"><Icon name="heart" /></span>Risk score</h2>
          <RiskGauge percent={result.risk_percent} category={result.risk_category} />
          <p className="risk-meaning">
            How likely the model thinks cardiovascular disease is present now, not a forecast for future years.
            Low, Moderate and High are this project's groups, not clinical ones.
          </p>
          <Limits estimated={estimated} age={result.inputs.age} />
        </section>
        <section className="result-inputs" aria-label="Your inputs">
          <InputTiles inputs={result.inputs} estimated={estimated} />
          <LifestyleNote inputs={result.inputs} />
        </section>
        <section aria-labelledby="explore-heading">
          <h2 id="explore-heading" className="visually-hidden">Explore your results</h2>
          <ul className="explore">
            {/* Only the main next step (the simulator) gets the blue arrow. */}
            {EXPLORE.map(([to, label, about], i) => (
              <li key={to}><Link className="btn btn-light" to={to}><span>{label} <small>{about}</small></span>{i === 0 && <span className="go"><Icon name="arrow" /></span>}</Link></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="result-col">
        <section className="card" aria-labelledby="shap-heading">
          <div className="card-head">
            <h2 id="shap-heading" className="card-title"><span className="title-icon"><Icon name="list" /></span>What moved your risk</h2>
            <span className="chip">SHAP explanation</span>
          </div>
          {result.shap ? (
            <>
              <MainPushes shap={result.shap} estimated={estimated} />
              <ShapLedger shap={result.shap} riskScore={result.risk_score} riskPercent={result.risk_percent} estimated={estimated} />
              <details className="exact">
                <summary>Show exact numbers</summary>
                <ShapTable shap={result.shap} estimated={estimated} />
              </details>
            </>
          ) : (
            <p role="alert">{result.shap_error ?? "No explanation was saved for this result."}</p>
          )}
        </section>

        <section className="card narrative" aria-labelledby="story-heading">
          <h2 id="story-heading" className="card-title"><span className="title-icon"><Icon name="chat" /></span>In plain words</h2>
          {result.narrative ? (
            // LLM replies may use **bold**; only paragraphs and emphasis are shown, never raw HTML.
            <div className="lead">
              <Markdown allowedElements={["p", "strong", "em"]} unwrapDisallowed>{result.narrative.text}</Markdown>
            </div>
          ) : <p>No narrative was saved for this result.</p>}
          {/* The ready-made text already ends with it. */}
          {!result.narrative?.text.includes(result.disclaimer) && <p className="disclaimer"><em>{result.disclaimer}</em></p>}
        </section>

      </div>
    </div>
  );
}
