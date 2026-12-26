// Risk result: score, SHAP explanation (UC-300), LLM narrative (UC-400). Figure 3.29.
import { useRef } from "react";
import { rich, t } from "../i18n.jsx";
import Markdown from "react-markdown";
import { Link } from "react-router";
import { effectText, effectTone, effectWord, groupNarrative, valueWithUnit } from "../format.js";
import useGrowingBars from "../useGrowingBars.js";
import useMedia from "../useMedia.js";
import ActionCards from "./ActionCards.jsx";
import Icon from "./Icon.jsx";
import NextStep from "./NextStep.jsx";
import RiskGauge from "./RiskGauge.jsx";
import ShapLedger from "./ShapLedger.jsx";
import TranslationNote from "./TranslationNote.jsx";
import "./ResultView.css";

// Typical values the backend uses for "I don't know" (CHANGES.md #23).
function typicalValues(estimated) {
  const parts = [];
  if (estimated.includes("ap_hi") || estimated.includes("ap_lo")) parts.push(`${t("blood pressure")} 120/80 mmHg`);
  if (estimated.includes("cholesterol")) parts.push(`${t("cholesterol")} ${t("Normal")}`);
  if (estimated.includes("gluc")) parts.push(`${t("glucose")} ${t("Normal")}`);
  return parts.join(", ");
}

// Ages in the training data. The form accepts 18 to 100 (CHANGES.md #30).
const TRAINED_AGES = [30, 65];

/** What limits this result, next to the score it limits. */
function Limits({ estimated, age, older }) {
  return (
    <>
      {estimated.length > 0 && (
        <p role="note" className="estimate">
          <Icon name="alert" />
          <span>
            {rich("<strong>Estimated result.</strong> Typical values stood in for what you did not know: {values}. Your real risk may be higher or lower. Get these checked at a clinic or pharmacy, then do a new assessment.", { values: typicalValues(estimated) })}
          </span>
        </p>
      )}
      {older && (
        <p role="note" className="estimate">
          <Icon name="alert" />
          <span>{rich("<strong>Saved with an earlier model.</strong> The effect of smoking was added later. This score is kept as it was. The same answers would now give a different score.")}</span>
        </p>
      )}
      {(age < TRAINED_AGES[0] || age > TRAINED_AGES[1]) && (
        <p role="note" className="estimate">
          <Icon name="alert" />
          <span>
            {rich("<strong>Less reliable at your age.</strong> The model learned from people aged {low} to {high}, and you entered {age}.", { low: TRAINED_AGES[0], high: TRAINED_AGES[1], age })}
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
      {inputs.drinks_per_week != null && <>{t("Alcohol: {n} drinks per week.", { n: inputs.drinks_per_week })}<br /></>}
      <small>{t("Cigarettes per day change the score. For alcohol the model uses only Yes or No, and for exercise only whether you reach 150 minutes a week. Your amounts also personalise the written advice.")}</small>
    </p>
  );
}

/** The biggest push each way, before the full chart. Only from the saved SHAP values. */
function MainPushes({ shap, estimated }) {
  const biggest = (sign) => shap.filter((item) => item.shap * sign > 0 && effectTone(item.shap) !== "none")
    .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap))[0];
  const line = (name, item) => item && (
    <li>
      {name}: <b>{t(item.label)}</b> ({valueWithUnit(item.feature, item.value)}
      {estimated.includes(item.feature) && <>, <span className="est">{t("estimated")}</span></>}), {effectText(item.shap)}
    </li>
  );
  return <ul className="main-pushes">{line(t("Biggest push up"), biggest(1))}{line(t("Biggest push down"), biggest(-1))}</ul>;
}

/** Table of every factor's SHAP contribution (also used by the What-If simulator). */
export function ShapTable({ shap, estimated = [] }) {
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

/** Big-number tiles for the inputs people can act on. */
function InputTiles({ inputs, estimated }) {
  const bpEstimated = estimated.includes("ap_hi") || estimated.includes("ap_lo");
  const minutes = inputs.activity_minutes;
  return (
    <div className="tiles">
      <div className={bpEstimated ? "tile tile-estimated" : "tile"}>
        <p className="tile-top"><span>{t("Blood pressure")}</span><span className="tile-icon"><Icon name="pulse" /></span></p>
        <p className="big-num">{inputs.ap_hi}<span className="unit">/{inputs.ap_lo} mmHg</span></p>
        <p className="tile-sub">{bpEstimated ? t("Estimated value") : t("Entered by you")}</p>
      </div>
      <div className="tile">
        <p className="tile-top"><span>{t("Exercise")}</span><span className="tile-icon"><Icon name="run" /></span></p>
        {minutes != null ? (
          <>
            <p className="big-num">{minutes}<span className="unit">{t("min a week")}</span></p>
            <span className="meter" style={{ "--done": Math.min(minutes / 150, 1) }} aria-hidden="true">
              {Array.from({ length: 15 }, (_, i) => <span key={i} className={i < Math.floor(minutes / 10) ? "on" : ""} />)}
            </span>
            <p className="tile-sub">{t("WHO guideline: 150")}</p>
          </>
        ) : (
          <p className="big-num">{inputs.active ? t("Active") : t("Not active")}</p>
        )}
      </div>
      <div className="tile">
        <p className="tile-top"><span>BMI</span><span className="tile-icon"><Icon name="body" /></span></p>
        <p className="big-num">{Number(inputs.bmi).toFixed(1)}</p>
        <p className="tile-sub">{t("From {weight} kg, {height} cm", { weight: inputs.weight, height: inputs.height })}</p>
      </div>
      <div className="tile">
        <p className="tile-top"><span>{t("Smoking")}</span><span className="tile-icon"><Icon name="smoke" /></span></p>
        {inputs.cigarettes_per_day != null ? (
          <p className="big-num">{inputs.cigarettes_per_day}<span className="unit">{t("cigarettes a day")}</span></p>
        ) : (
          <p className="big-num">{inputs.smoke ? t("Yes") : t("No")}</p>
        )}
        <p className="tile-sub">{t("Entered by you")}</p>
      </div>
    </div>
  );
}

const EXPLORE = [
  ["/plan", "View Health Action Plan", "calendar", "butter", "Daily tasks based on your result"],
  ["/navigator", "Ask the Care Navigator", "chat", "lavender", "Questions about heart health"],
  ["/history", "View All History", "list", "sky", "Every assessment you have done"],
];

/** LLM replies may use **bold**; only paragraphs and emphasis are shown, never raw HTML. */
function Prose({ children }) {
  return <Markdown allowedElements={["p", "strong", "em"]} unwrapDisallowed>{children}</Markdown>;
}

/** The saved explanation. Desktop groups its sentences under short headings; the words and their order never change. */
function Narrative({ text, desktop, estimated }) {
  const groups = desktop ? groupNarrative(text) : null;
  // The saved text can name an assumed value like a real one, so the assumed values are listed beside it.
  const assumed = desktop && estimated.length > 0 && (
    <p role="note" className="story-assumed">
      <Icon name="alert" /><span>{rich("<strong>Estimated, not measured:</strong> {values}. These are assumed typical values, not your own readings.", { values: typicalValues(estimated) })}</span>
    </p>
  );
  if (!groups) return <><div className="lead"><Prose>{text}</Prose></div>{assumed}</>;
  return (
    <div className="story">
      <div className="story-opening"><Prose>{groups.opening}</Prose></div>
      <h3>{t("What affected it")}</h3>
      {assumed}
      <Prose>{groups.factors.join("\n\n")}</Prose>
      <h3>{t("What to do next")}</h3>
      <Prose>{groups.advice}</Prose>
    </div>
  );
}

export default function ResultView({ result, translation }) {
  const estimated = result.estimated_fields ?? [];
  const desktop = useMedia("(min-width: 1101px)");
  const box = useRef(null);
  useGrowingBars(box, desktop);

  const risk = (
    <section className="card card-dark risk-card" aria-labelledby="risk-heading">
      <h2 id="risk-heading" className="card-title"><span className="title-icon"><Icon name="heart" /></span>{t("Risk score")}</h2>
      <RiskGauge percent={result.risk_percent} category={result.risk_category} detailed={desktop} />
      <p className="risk-meaning">
        {t("How likely the model thinks cardiovascular disease is present now, not a forecast for future years. Low, Moderate and High are this project's groups, not clinical ones.")}
      </p>
      <Limits estimated={estimated} age={result.inputs.age} older={result.older_model} />
    </section>
  );
  const inputs = (
    <section className="result-inputs" aria-label={t("Your inputs")}>
      <InputTiles inputs={result.inputs} estimated={estimated} />
      <LifestyleNote inputs={result.inputs} />
    </section>
  );
  const factors = (
    <section className="card factors" aria-labelledby="shap-heading">
      <div className="card-head">
        <h2 id="shap-heading" className="card-title"><span className="title-icon"><Icon name="list" /></span>{t("What moved your risk")}</h2>
        <span className="chip">{t("SHAP explanation")}</span>
      </div>
      {result.shap ? (
        <>
          <MainPushes shap={result.shap} estimated={estimated} />
          <ShapLedger shap={result.shap} riskScore={result.risk_score} riskPercent={result.risk_percent} estimated={estimated} />
          <details className="exact">
            <summary>{t("Show exact numbers")}</summary>
            <ShapTable shap={result.shap} estimated={estimated} />
          </details>
        </>
      ) : (
        <p role="alert">{t(result.shap_error ?? "No explanation was saved for this result.")}</p>
      )}
    </section>
  );
  const story = (
    <section className="card narrative" aria-labelledby="story-heading">
      <h2 id="story-heading" className="card-title"><span className="title-icon"><Icon name="chat" /></span>{t("In plain words")}</h2>
      <TranslationNote {...translation} />
      {result.narrative ? (
        <Narrative text={result.narrative.text} desktop={desktop} estimated={estimated} />
      ) : <p>{t("No narrative was saved for this result.")}</p>}
      {/* The ready-made text already ends with it. */}
      {!result.narrative?.text.includes(t(result.disclaimer)) && <p className="disclaimer"><em>{t(result.disclaimer)}</em></p>}
    </section>
  );

  const next = (
    <NextStep title={t("Try healthier habits in the What-If Simulator")}
      about={t("Change your smoking, exercise or weight and see how the estimate moves.")}>
      <Link className="btn btn-primary" to="/simulator">{t("Open What-If Simulator")}</Link>
    </NextStep>
  );

  // Desktop: the score beside what it means, the user's numbers, the chart, then the next steps. The page is built in
  // that order, so the Tab key follows what is on the screen.
  if (desktop) {
    return (
      <div className="result-wide" ref={box}>
        {risk}
        {story}
        {inputs}
        {factors}
        {next}
        <section className="dash-actions" aria-labelledby="explore-heading">
          <h2 id="explore-heading">{t("More to explore")}</h2>
          <ActionCards items={EXPLORE} />
        </section>
      </div>
    );
  }
  return (
    <div className="result">
      <div className="result-col">
        {risk}
        {inputs}
      </div>
      <div className="result-col">
        {factors}
        {story}
        {next}
        <section aria-labelledby="explore-heading">
          <h2 id="explore-heading" className="visually-hidden">{t("More to explore")}</h2>
          <ul className="explore">
            {EXPLORE.map(([to, label, , , about]) => (
              <li key={to}><Link className="btn btn-light" to={to}><span>{t(label)} <small>{t(about)}</small></span></Link></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
