// UC-500 Simulate Lifestyle Changes (Figure 3.30).
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiRequest } from "../api.js";
import FieldError from "../components/FieldError.jsx";
import Markdown from "react-markdown";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { described, displayValue, formatDate } from "../format.js";
import { ShapTable } from "../components/ResultView.jsx";
import RiskGauge from "../components/RiskGauge.jsx";
import ShapLedger from "../components/ShapLedger.jsx";
import YesNoField from "../components/YesNoField.jsx";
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

function formFrom(inputs) {
  return Object.fromEntries(CHANGEABLE.map((name) => [name, inputs[name] == null ? "" : String(inputs[name])]));
}

/** Only the values the user changed, as numbers. */
function changesFrom(form, inputs) {
  return Object.fromEntries(CHANGEABLE
    .filter((name) => form[name] !== "" && Number(form[name]) !== Number(inputs[name]))
    .map((name) => [name, Number(form[name])]));
}

function changeSentence(points) {
  if (points === 0) return "The model's estimate stays the same in this scenario.";
  return `The model's estimate is ${Math.abs(points)} percentage points ${points < 0 ? "lower" : "higher"} in this scenario.`;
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
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [simulation, setSimulation] = useState(null);
  const [sentChanges, setSentChanges] = useState({});
  const heading = useRef(null);
  const comparison = useRef(null);

  // The result opens below the form: bring it into view and tell screen readers.
  useEffect(() => {
    if (!simulation) return;
    heading.current.focus({ preventScroll: true });
    comparison.current.scrollIntoView?.({ block: "nearest" });
  }, [simulation]);

  useEffect(() => {
    apiRequest("/simulation")
      .then((data) => {
        setInputs(data.inputs);
        setEstimated(data.estimated_fields ?? []);
        setBasedOn(data.prediction_date ?? "");
        setForm(formFrom(data.inputs));
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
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

  return (
    <>
      <PageHeader icon="gauge" title="What-If Simulator" lead="Try different lifestyle values and see how the model's estimate changes.">
        {basedOn && <span className="chip">Based on your latest assessment,  {formatDate(basedOn)}</span>}
      </PageHeader>

      {loadError && (
        <>
          <p role="alert">{loadError}</p>
          <p><Link className="btn btn-primary" to="/assessment">New Assessment</Link></p>
        </>
      )}
      {!form && !loadError && <Skeleton cards={2} lines={4} />}

      {form && (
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
            <p className="help">
              For exercise, the model only checks if you reach 150 minutes a week (WHO guideline). For alcohol, it only
              checks if you drink or not. Smaller changes to these two do not move the estimate.
            </p>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{error}</p>}
            <div className="submit-row">
              <button type="submit" disabled={busy}>{busy ? "Simulating..." : "Simulate"}</button>
            </div>
          </section>
        </form>
      )}

      {simulation && (
        <section className="sim-result" aria-labelledby="sim-heading">
          <h2 id="sim-heading" ref={heading} tabIndex={-1}>Simulation result</h2>
          <div role="status">
            {outdated && (
              <p className="outdated"><Icon name="alert" size={18} />You changed the values after this simulation. Press
                Simulate to update the result.</p>
            )}
          </div>
          <div className="card compare" ref={comparison}>
            <div className="compare-side">
              <h3 className="compare-caption">Your assessment</h3>
              <RiskGauge percent={simulation.original.risk_percent} category={simulation.original.risk_category} size="small" />
            </div>
            <span className="compare-arrow" aria-hidden="true"><Icon name="right" size={28} /></span>
            <div className="compare-side">
              <h3 className="compare-caption">What-if scenario</h3>
              <RiskGauge percent={simulation.simulated.risk_percent} category={simulation.simulated.risk_category} size="small" />
            </div>
            <p className={`delta ${points < 0 ? "delta-down" : points > 0 ? "delta-up" : ""}`}>{changeSentence(points)}</p>
            <ul className="fixed-values" aria-label="Values changed in this scenario">
              {Object.entries(sentChanges).map(([name, value]) => (
                <li key={name}>{LABELS[name]}: {displayValue(name, inputs[name])} to {displayValue(name, value)}</li>
              ))}
            </ul>
            <p className="help">
              Both estimates use the current model. This shows how it reacts to different values, not what would happen in
              real life.{looksOff && " The two percentages are rounded down; the difference uses the exact estimates."}
            </p>
          </div>

          <div className="sim-explain">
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

            <section className="card narrative" aria-labelledby="means-heading">
              <h3 id="means-heading">What this means</h3>
              <div className="lead">
                <Markdown allowedElements={["p", "strong", "em"]} unwrapDisallowed>{simulation.narrative.text}</Markdown>
              </div>
              {/* The ready-made text already ends with it. */}
              {!simulation.narrative.text.includes(simulation.disclaimer) && <p className="disclaimer"><em>{simulation.disclaimer}</em></p>}
              <button type="button" className="plan-button" onClick={() => navigate("/plan", { state: { lifestyle: sentChanges } })}>
                Create a health plan with these values
              </button>
            </section>
          </div>

        </section>
      )}
    </>
  );
}
