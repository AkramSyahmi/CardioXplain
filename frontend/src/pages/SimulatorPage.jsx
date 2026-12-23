// UC-500 Simulate Lifestyle Changes (Figure 3.30).
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiRequest } from "../api.js";
import FieldError from "../components/FieldError.jsx";
import Markdown from "react-markdown";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { described, displayValue, formatDate, groupNarrative } from "../format.js";
import { ShapTable } from "../components/ResultView.jsx";
import RiskGauge, { useMovingNumber } from "../components/RiskGauge.jsx";
import ShapLedger from "../components/ShapLedger.jsx";
import SliderField from "../components/SliderField.jsx";
import YesNoField from "../components/YesNoField.jsx";
import useGrowingBars from "../useGrowingBars.js";
import useMedia from "../useMedia.js";
import { scrollBehavior } from "../motion.js";
import "./SimulatorPage.css";
import Skeleton from "../components/Skeleton.jsx";

const CHANGEABLE = ["smoke", "alco", "active", "weight", "cigarettes_per_day", "drinks_per_week", "activity_minutes"];

// Each lifestyle item: an amount box (CHANGES.md #24), or Yes/No for an old assessment saved without amounts.
const LIFESTYLE = [
  { amount: "cigarettes_per_day", flag: "smoke", label: "Smoking", amountLabel: "Cigarettes per day" },
  { amount: "drinks_per_week", flag: "alco", label: "Alcohol intake", amountLabel: "Alcoholic drinks per week" },
  { amount: "activity_minutes", flag: "active", label: "Physical activity",
    amountLabel: "Moderate exercise (min/week)" },
];
const LABELS = Object.fromEntries([["weight", "Weight (kg)"],
  ...LIFESTYLE.flatMap((item) => [[item.amount, item.amountLabel], [item.flag, item.label]])]);

// Desktop sliders. min and max are the API's own limits; easy is where the slider ends for everyday values.
const SLIDERS = {
  cigarettes_per_day: { label: "Cigarettes", unit: "per day", max: 100, easy: 40 },
  drinks_per_week: { label: "Alcoholic drinks", unit: "per week", max: 100, easy: 30 },
  activity_minutes: { label: "Moderate exercise", unit: "min/week", max: 3000, easy: 600, step: 10, goal: [150, "150, WHO guideline"] },
  weight: { label: "Weight", unit: "kg", min: 20, max: 300, easy: 160 },
};

const MODEL_NOTE = "For exercise, the model only checks if you reach 150 minutes a week (WHO guideline). For alcohol, it only "
  + "checks if you drink or not. Smaller changes to these two do not move the estimate.";

function formFrom(inputs) {
  return Object.fromEntries(CHANGEABLE.map((name) => [name, inputs[name] == null ? "" : String(inputs[name])]));
}

/** Only the values the user changed, as numbers. */
function changesFrom(form, inputs) {
  return Object.fromEntries(CHANGEABLE
    .filter((name) => form[name] !== "" && Number(form[name]) !== Number(inputs[name]))
    .map((name) => [name, Number(form[name])]));
}

function changeSentence(points, same = true) {
  if (points === 0) return `The model's estimate ${same ? "stays the same" : "changes by less than 0.1 percentage points"} in this scenario.`;
  return `The model's estimate is ${Math.abs(points)} percentage points ${points < 0 ? "lower" : "higher"} in this scenario.`;
}

/** Desktop: the API's exact difference as a large number. It counts on the same sweep as the gauge and ends on that value. */
function Difference({ points, same }) {
  const number = useRef(null);
  const done = useMovingNumber(number, 0, 100) / 100;
  const shown = Math.abs(done === 1 ? points : points * done).toFixed(1);
  return (
    <p className={`risk-diff ${points < 0 ? "is-lower" : points > 0 ? "is-higher" : ""}`}>
      <span className="visually-hidden">{changeSentence(points, same)}</span>
      <strong ref={number} aria-hidden="true">{shown === "0.0" ? "" : points < 0 ? "−" : "+"}{shown}</strong>
      <span aria-hidden="true">percentage points<small>{points === 0 ? (same ? "The model's estimate stays the same" : "The model's estimate changes by less than 0.1") : `${points < 0 ? "Lower" : "Higher"} model estimate`} in this scenario</small></span>
    </p>
  );
}

/** Desktop: every changed value, the assessment's beside the what-if one, in the order of the sliders. */
function ChangedValues({ inputs, changes }) {
  const names = [...LIFESTYLE.flatMap((item) => [item.amount, item.flag]), "weight"].filter((name) => name in changes);
  return (
    <ul className="changed-values" aria-label="Values changed in this scenario">
      {names.map((name) => (
        <li key={name}>
          <p>{SLIDERS[name] ? <>{SLIDERS[name].label} <small>{SLIDERS[name].unit}</small></> : LABELS[name]}</p>
          <span><small>Assessment</small> {displayValue(name, inputs[name])}</span>{" "}
          <span className="is-new"><small>What-if</small> {displayValue(name, changes[name])}</span>
        </li>
      ))}
    </ul>
  );
}

function Prose({ children }) {
  return <Markdown allowedElements={["p", "strong", "em"]} unwrapDisallowed>{children}</Markdown>;
}

/** Under each box: is this the assessment's value or a what-if value? */
function Compared({ name, form, inputs }) {
  const original = displayValue(name, inputs[name]);
  const changed = form[name] !== "" && Number(form[name]) !== Number(inputs[name]);
  return (
    <small id={`${name}-original`} className={changed ? "help changed" : "help"}>
      {form[name] === "" ? `Empty: ${original} will be used` : changed ? `Changed from ${original}` : "Same as your assessment"}
    </small>
  );
}

export default function SimulatorPage() {
  const navigate = useNavigate();
  const [inputs, setInputs] = useState(null);
  const [estimated, setEstimated] = useState([]);
  const [basedOn, setBasedOn] = useState("");
  const [form, setForm] = useState(null);
  const [noAssessment, setNoAssessment] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [simulation, setSimulation] = useState(null);
  const [sentChanges, setSentChanges] = useState({});
  const [run, setRun] = useState(0); // a new number per simulation, so its result opens from the start
  const heading = useRef(null);
  const comparison = useRef(null);
  const desktop = useMedia("(min-width: 1101px)");
  useGrowingBars(comparison, desktop && simulation);

  // The result opens below the form: bring it into view and tell screen readers.
  useEffect(() => {
    if (!simulation) return;
    heading.current.focus({ preventScroll: true });
    if (window.matchMedia?.("(min-width: 1101px)").matches) {
      heading.current.scrollIntoView?.({ block: "start", behavior: scrollBehavior() });
    } else comparison.current.querySelector(".compare").scrollIntoView?.({ block: "nearest" });
  }, [simulation]);

  useEffect(() => {
    apiRequest("/simulation")
      .then((data) => {
        setInputs(data.inputs);
        setEstimated(data.estimated_fields ?? []);
        setBasedOn(data.prediction_date ?? "");
        setForm(formFrom(data.inputs));
      })
      .catch((err) => (err.status === 404 ? setNoAssessment : setLoadError)(err.message));
  }, []);

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  function reset() {
    setForm(formFrom(inputs));
    setSimulation(null);
    setSentChanges({});
    setError("");
    setFields({});
  }

  async function simulate(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setFields({});
    const changes = changesFrom(form, inputs);
    if (Object.keys(changes).length === 0) {
      setError("Please change at least one lifestyle value.");
      return;
    }
    setBusy(true);
    try {
      setSimulation(await apiRequest("/simulation", { method: "POST", body: changes }));
      setSentChanges(changes);
      setRun((number) => number + 1);
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  const points = simulation?.change_percent_points;
  const outdated = simulation && JSON.stringify(changesFrom(form, inputs)) !== JSON.stringify(sentChanges);
  // The two big percentages are rounded down, so their difference may not match the exact one.
  const looksOff = simulation
    && Math.abs(simulation.simulated.risk_percent - simulation.original.risk_percent - points) >= 0.05;
  // "I don't know" values from the assessment (CHANGES.md #23) stay marked as estimated here too.
  const mark = (...names) => (names.some((name) => estimated.includes(name)) ? " (estimated)" : "");

  const changed = form ? Object.keys(changesFrom(form, inputs)).length : 0;
  const edited = form && (simulation || error || CHANGEABLE.some((name) => form[name] !== formFrom(inputs)[name]));
  const fixed = inputs && [
    ["Age", `${inputs.age} years`],
    ["Gender", displayValue("gender", inputs.gender)],
    ["Height", `${inputs.height} cm`],
    ["Blood pressure", `${inputs.ap_hi}/${inputs.ap_lo} mmHg`, Boolean(mark("ap_hi", "ap_lo"))],
    ["Cholesterol", displayValue("cholesterol", inputs.cholesterol), Boolean(mark("cholesterol"))],
    ["Glucose", displayValue("gluc", inputs.gluc), Boolean(mark("gluc"))],
  ];

  const factors = simulation && (
    <section className="card" aria-labelledby="after-heading">
      <h3 id="after-heading">Factors in the simulated estimate</h3>
      {simulation.simulated.shap ? (
        <>
          <p className="help">
            This explains the simulated estimate, not the difference between the two. One change can also move the
            effect of other factors.
          </p>
          <ShapLedger shap={simulation.simulated.shap} riskScore={simulation.simulated.risk_score}
            riskPercent={simulation.simulated.risk_percent} estimated={estimated} simulated />
          <details className="exact">
            <summary>Show exact numbers</summary>
            <ShapTable shap={simulation.simulated.shap} estimated={estimated} />
          </details>
        </>
      ) : <p role="alert">{simulation.simulated.shap_error}</p>}
    </section>
  );
  const story = desktop && simulation ? groupNarrative(simulation.narrative.text) : null;
  const meaning = simulation && (
    <section className="card narrative" key={`meaning-${run}`} aria-labelledby="means-heading">
      <h3 id="means-heading">What this means</h3>
      {story ? (
        <div className="sim-story">
          <div className="sim-opening"><Prose>{story.opening}</Prose></div>
          <Prose>{story.factors.join("\n\n")}</Prose>
          <h4>What to do next</h4>
          <Prose>{story.advice}</Prose>
        </div>
      ) : <div className="lead"><Prose>{simulation.narrative.text}</Prose></div>}
      {/* The ready-made text already ends with it. */}
      {!simulation.narrative.text.includes(simulation.disclaimer) && <p className="disclaimer"><em>{simulation.disclaimer}</em></p>}
      <button type="button" className="plan-button" onClick={() => navigate("/plan", { state: { lifestyle: sentChanges } })}>
        Create a health plan with these values
      </button>
    </section>
  );

  return (
    <>
      <PageHeader icon="gauge" title="What-If Simulator" lead="Try different lifestyle values and see how the model's estimate changes.">
        {basedOn && <span className="chip">Based on your latest assessment,  {formatDate(basedOn)}</span>}
      </PageHeader>

      {noAssessment && (
        <div className="empty">
          <p role="alert">{noAssessment}</p>
          <p><Link className="btn btn-primary" to="/assessment">New Assessment</Link></p>
        </div>
      )}
      {loadError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{loadError}</p>}
      {!form && !noAssessment && !loadError && <Skeleton cards={2} lines={4} />}

      {form && desktop && (
        <form className="sim-wide sim-controls" onSubmit={simulate} aria-busy={busy} noValidate>
          <section className="card" aria-labelledby="fixed-heading">
            <div className="card-head">
              <h2 id="fixed-heading">Your fixed values</h2>
              <p className="help">From your assessment. The simulator does not change these.</p>
            </div>
            <dl className="sim-fixed">
              {fixed.map(([name, value, isEstimated]) => (
                <div key={name}><dt>{name}</dt><dd>{value}{isEstimated && <span className="est">Estimated</span>}</dd></div>
              ))}
            </dl>
          </section>

          <section className="card" aria-labelledby="change-heading">
            <div className="card-head">
              <h2 id="change-heading">Lifestyle changes to try</h2>
              <p className="help sim-key"><i aria-hidden="true" />marks your assessment. The boxes also take numbers past the end of a slider.</p>
            </div>
            <div className="sim-sliders">
              {[...LIFESTYLE, { amount: "weight" }].map((item) => (inputs[item.amount] == null ? (
                <div className="field" key={item.flag}>
                  <YesNoField name={item.flag} label={item.label} form={form} fields={fields} onChange={change} />
                  <Compared name={item.flag} form={form} inputs={inputs} />
                </div>
              ) : (
                <SliderField key={item.amount} name={item.amount} {...SLIDERS[item.amount]} value={form[item.amount]}
                  original={inputs[item.amount]} fields={fields} onChange={(name, value) => setForm({ ...form, [name]: value })} />
              )))}
            </div>
            <p className="help sim-note">{MODEL_NOTE}</p>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{error}</p>}
            <div className="sim-actions">
              <p>{changed === 0 ? "Move a slider or type a number to start." : `${changed} value${changed === 1 ? "" : "s"} changed`}</p>
              <button type="button" className="btn btn-light" onClick={reset} disabled={busy || !edited}>Reset</button>
              <button type="submit" disabled={busy}><span key={busy}>{busy ? "Simulating..." : "Simulate"}</span></button>
            </div>
          </section>
        </form>
      )}

      {form && !desktop && (
        <form className="sim-form" onSubmit={simulate} noValidate>
          <section className="card" aria-labelledby="fixed-heading">
            <h2 id="fixed-heading">Your fixed values</h2>
            <p className="help">From your assessment. The simulator does not change these.</p>
            <ul className="fixed-values">
              <li>Age: {inputs.age} years</li>
              <li>Gender: {displayValue("gender", inputs.gender)}</li>
              <li>Height: {inputs.height} cm</li>
              <li>Blood pressure: {inputs.ap_hi}/{inputs.ap_lo} mmHg{mark("ap_hi", "ap_lo")}</li>
              <li>Cholesterol: {displayValue("cholesterol", inputs.cholesterol)}{mark("cholesterol")}</li>
              <li>Glucose: {displayValue("gluc", inputs.gluc)}{mark("gluc")}</li>
            </ul>
          </section>

          <section className="card" aria-labelledby="change-heading">
            <h2 id="change-heading">Lifestyle changes to try</h2>
            <div className="field-grid">
              {LIFESTYLE.map((item) => (inputs[item.amount] == null ? (
                <div className="field" key={item.flag}>
                  <YesNoField name={item.flag} label={item.label} form={form} fields={fields} onChange={change} />
                  <Compared name={item.flag} form={form} inputs={inputs} />
                </div>
              ) : (
                <div className="field" key={item.amount}>
                  <label htmlFor={item.amount}>{item.amountLabel}</label>
                  <input id={item.amount} name={item.amount} type="number" inputMode="numeric" value={form[item.amount]}
                    onChange={change} {...described(fields, item.amount, `${item.amount}-original`)} />
                  <Compared name={item.amount} form={form} inputs={inputs} />
                  <FieldError fields={fields} name={item.amount} />
                </div>
              )))}
              <div className="field">
                <label htmlFor="weight">Weight (kg)</label>
                <input id="weight" name="weight" type="number" inputMode="decimal" value={form.weight} onChange={change}
                  {...described(fields, "weight", "weight-original")} />
                <Compared name="weight" form={form} inputs={inputs} />
                <FieldError fields={fields} name="weight" />
              </div>
            </div>
            <p className="help">{MODEL_NOTE}</p>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{error}</p>}
            <div className="submit-row">
              <button type="submit" disabled={busy}>{busy ? "Simulating..." : "Simulate"}</button>
            </div>
          </section>
        </form>
      )}

      {simulation && (
        <section className={desktop ? "sim-result sim-wide" : "sim-result"} aria-labelledby="sim-heading" ref={comparison}>
          <h2 id="sim-heading" ref={heading} tabIndex={-1}>Simulation result</h2>
          <div role="status">
            {outdated && (
              <p className="outdated"><Icon name="alert" size={18} />You changed the values after this simulation. Press
                Simulate to update the result.</p>
            )}
          </div>
          <div className={desktop ? "card card-dark compare" : "card compare"} key={run}>
            <div className="compare-side">
              <h3 className="compare-caption">Your assessment</h3>
              <RiskGauge percent={simulation.original.risk_percent} category={simulation.original.risk_category} size="small" {...(desktop && { size: "large", detailed: true, from: simulation.original.risk_percent })} />
            </div>
            <span className="compare-arrow" aria-hidden="true"><Icon name="right" size={28} /></span>
            <div className="compare-side">
              <h3 className="compare-caption">What-if scenario</h3>
              <RiskGauge percent={simulation.simulated.risk_percent} category={simulation.simulated.risk_category} size="small"
                {...(desktop && { size: "large", detailed: true, from: simulation.original.risk_percent })} />
            </div>
            {desktop ? <><Difference points={points} same={simulation.original.risk_score === simulation.simulated.risk_score} /><ChangedValues inputs={inputs} changes={sentChanges} /></> : <>
            <p className={`delta ${points < 0 ? "delta-down" : points > 0 ? "delta-up" : ""}`}>{changeSentence(points)}</p>
            <ul className="fixed-values" aria-label="Values changed in this scenario">
              {Object.entries(sentChanges).map(([name, value]) => (
                <li key={name}>{LABELS[name]}: {displayValue(name, inputs[name])} to {displayValue(name, value)}</li>
              ))}
            </ul></>}
            <p className="help">
              Both estimates use the current model. This shows how it reacts to different values, not what would happen in
              real life.{looksOff && " The two percentages are rounded down; the difference uses the exact estimates."}
            </p>
          </div>

          <div className="sim-explain">
            {desktop ? <>{meaning}{factors}</> : <>{factors}{meaning}</>}
          </div>

        </section>
      )}
    </>
  );
}
