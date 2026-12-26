// UC-500 Simulate Lifestyle Changes (Figure 3.30).
import { useEffect, useRef, useState } from "react";
import { t, useLanguage } from "../i18n.jsx";
import { Link, useNavigate } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import { translateSaved } from "../usePlanTranslation.js";
import FieldError from "../components/FieldError.jsx";
import Markdown from "react-markdown";
import Icon from "../components/Icon.jsx";
import NextStep from "../components/NextStep.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { described, displayValue, formatDate, groupNarrative } from "../format.js";
import FactorExplanation from "../components/FactorExplanation.jsx";
import RiskGauge, { useMovingNumber } from "../components/RiskGauge.jsx";
import SliderField from "../components/SliderField.jsx";
import YesNoField from "../components/YesNoField.jsx";
import useGrowingBars from "../useGrowingBars.js";
import useMedia from "../useMedia.js";
import { scrollBehavior } from "../motion.js";
import "./SimulatorPage.css";
import Skeleton from "../components/Skeleton.jsx";
import TranslationNote from "../components/TranslationNote.jsx";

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

const STEPS = [
  ["Adjust", "Change one or more lifestyle values."],
  ["Simulate", "Run the model using your selected values."],
  ["Compare", "Explore how the model's estimate changes."],
];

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
  if (points === 0) {
    return same ? t("The model's estimate stays the same in this scenario.") : t("The model's estimate changes by less than 0.1 percentage points in this scenario.");
  }
  const values = { points: Math.abs(points).toFixed(1) };
  return points < 0 ? t("The model's estimate is {points} percentage points lower in this scenario.", values)
    : t("The model's estimate is {points} percentage points higher in this scenario.", values);
}

/** Desktop: the API's difference as a large number. It counts on the same sweep as the gauge and ends on that value. */
function Difference({ points, same }) {
  const number = useRef(null);
  const done = useMovingNumber(number, 0, 100) / 100;
  const shown = Math.abs(done === 1 ? points : points * done).toFixed(1);
  return (
    <p className={`risk-diff ${points < 0 ? "is-lower" : points > 0 ? "is-higher" : ""}`}>
      <span className="visually-hidden">{changeSentence(points, same)}</span>
      <strong ref={number} aria-hidden="true">{shown === "0.0" ? "" : points < 0 ? "−" : "+"}{shown}</strong>
      <span aria-hidden="true">{t("percentage points")}<small>{points < 0 ? t("Lower model estimate in this scenario") : points > 0 ? t("Higher model estimate in this scenario")
        : same ? t("The model's estimate stays the same in this scenario") : t("The model's estimate changes by less than 0.1 in this scenario")}</small></span>
    </p>
  );
}

/** Desktop: every changed value, the assessment's beside the what-if one, in the order of the sliders. */
function ChangedValues({ inputs, changes }) {
  const names = [...LIFESTYLE.flatMap((item) => [item.amount, item.flag]), "weight"].filter((name) => name in changes);
  return (
    <ul className="changed-values" aria-label={t("Values changed in this scenario")}>
      {names.map((name) => (
        <li key={name}>
          <p>{SLIDERS[name] ? <>{t(SLIDERS[name].label)} <small>{t(SLIDERS[name].unit)}</small></> : t(LABELS[name])}</p>
          <span><small>{t("Assessment")}</small> {displayValue(name, inputs[name])}</span>{" "}
          <span className="is-new"><small>{t("What-if")}</small> {displayValue(name, changes[name])}</span>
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
      {form[name] === "" ? t("Empty: {value} will be used", { value: original }) : changed ? t("Changed from {value}", { value: original }) : t("Same as your assessment")}
    </small>
  );
}

export default function SimulatorPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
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
  const lang = useLanguage();
  const [retold, setRetold] = useState(null); // the explanation again, after the language was changed
  const [failed, setFailed] = useState(""); // the language it could not be given in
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

  // Simulations are not saved, so after a language change the same values are sent again for the text. The numbers stay.
  const written = retold?.language === lang ? lang : simulation?.narrative.language;
  const waiting = Boolean(written) && written !== lang;
  useEffect(() => {
    if (!waiting || failed === lang) return undefined;
    let current = true;
    translateSaved("/simulation", sentChanges)
      .then((data) => current && setRetold(data.narrative)).catch(() => current && setFailed(lang));
    return () => { current = false; };
  }, [waiting, failed, lang, sentChanges]);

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
      setRetold(null);
      setFailed("");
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
  const same = simulation?.original.risk_score === simulation?.simulated.risk_score;
  // "I don't know" values from the assessment (CHANGES.md #23) stay marked as estimated here too.
  const mark = (...names) => (names.some((name) => estimated.includes(name)) ? ` (${t("estimated")})` : "");

  const changed = form ? Object.keys(changesFrom(form, inputs)).length : 0;
  const edited = form && (simulation || error || CHANGEABLE.some((name) => form[name] !== formFrom(inputs)[name]));
  const fixed = inputs && [
    ["Age", `${inputs.age} ${t("years")}`],
    ["Gender", displayValue("gender", inputs.gender)],
    ["Height", `${inputs.height} cm`],
    ["Blood pressure", `${inputs.ap_hi}/${inputs.ap_lo} mmHg`, Boolean(mark("ap_hi", "ap_lo"))],
    ["Cholesterol", displayValue("cholesterol", inputs.cholesterol), Boolean(mark("cholesterol"))],
    ["Glucose", displayValue("gluc", inputs.gluc), Boolean(mark("gluc"))],
  ];

  const factors = simulation && (
    <section className="card" aria-labelledby="after-heading">
      <h3 id="after-heading">{t("What influenced the simulated estimate?")}</h3>
      {simulation.simulated.shap ? (
        <>
          <p className="help">
            {t("This explains the simulated estimate, not the difference between the two. One change can also move the effect of other factors.")}
          </p>
          <FactorExplanation shap={simulation.simulated.shap} riskScore={simulation.simulated.risk_score}
            riskPercent={simulation.simulated.shown_percent.toFixed(1)} estimated={estimated} simulated />
        </>
      ) : <p role="alert">{t(simulation.simulated.shap_error)}</p>}
    </section>
  );
  const narrative = retold?.language === lang ? retold : simulation?.narrative;
  const story = desktop && simulation ? groupNarrative(narrative.text) : null;
  const meaning = simulation && (
    <section className="card narrative" key={`meaning-${run}`} aria-labelledby="means-heading">
      <h3 id="means-heading">{t("What this means")}</h3>
      <TranslationNote state={!waiting ? "" : failed === lang ? "failed" : "working"} retry={() => setFailed("")} />
      {story ? (
        <div className="sim-story">
          <div className="sim-opening"><Prose>{story.opening}</Prose></div>
          <Prose>{story.factors.join("\n\n")}</Prose>
          <h4>{t("What to do next")}</h4>
          <Prose>{story.advice}</Prose>
        </div>
      ) : <div className="lead"><Prose>{narrative.text}</Prose></div>}
      {/* The ready-made text already ends with it. */}
      {!narrative.text.includes(t(simulation.disclaimer)) && <p className="disclaimer"><em>{t(simulation.disclaimer)}</em></p>}
    </section>
  );
  const next = simulation && (
    <NextStep title={t("Make a plan from your assessment")}
      about={`${t("The Health Action Plan uses your saved assessment. It does not use the numbers you tried here.")}${simulation.plan_focus?.length ? ` ${t("You can choose what to focus on.")}` : ""}`}>
      <button type="button" onClick={() => navigate("/plan", { state: { focus: simulation.plan_focus, user_id: user.user_id } })}>
        {t("Go to Health Action Plan")}
      </button>
    </NextStep>
  );

  return (
    <>
      <PageHeader icon="gauge" title={t("What-If Simulator")} lead={t("Try different lifestyle values and see how the model's estimate changes.")}>
        {basedOn && <span className="chip">{t("Based on your latest assessment, {date}", { date: formatDate(basedOn) })}</span>}
      </PageHeader>

      {noAssessment && (
        <div className="empty">
          <p role="alert">{t(noAssessment)}</p>
          <p><Link className="btn btn-primary" to="/assessment">{t("New Assessment")}</Link></p>
        </div>
      )}
      {loadError && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(loadError)}</p>}
      {!form && !noAssessment && !loadError && <Skeleton cards={2} lines={4} />}

      {form && desktop && (
        <ol className="sim-steps" aria-label={t("How the simulator works")}>
          {STEPS.map(([name, about], i) => (
            <li key={name}><span aria-hidden="true">{`0${i + 1}`}</span><p><b>{t(name)}</b>{t(about)}</p></li>
          ))}
        </ol>
      )}
      {form && desktop && (
        <form className="sim-wide sim-controls" data-unsaved={changed > 0 || Boolean(simulation) || undefined} onSubmit={simulate} aria-busy={busy} noValidate>
          <section className="card" aria-labelledby="fixed-heading">
            <div className="card-head">
              <h2 id="fixed-heading">{t("Your fixed values")}</h2>
              <p className="help">{t("From your assessment. The simulator does not change these.")}</p>
            </div>
            <dl className="sim-fixed">
              {fixed.map(([name, value, isEstimated]) => (
                <div key={name}><dt>{t(name)}</dt><dd>{value}{isEstimated && <span className="est">{t("Estimated")}</span>}</dd></div>
              ))}
            </dl>
          </section>

          <section className="card" aria-labelledby="change-heading">
            <div className="card-head">
              <h2 id="change-heading">{t("Lifestyle changes to try")}</h2>
              <p className="help sim-key"><i aria-hidden="true" />{t("marks your assessment. The boxes also take numbers past the end of a slider.")}</p>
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
            <p className="help sim-note">{t(MODEL_NOTE)}</p>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
            <div className="sim-actions">
              <p>{changed === 0 ? t("Move a slider or type a number to start.") : changed === 1 ? t("1 value changed") : t("{n} values changed", { n: changed })}</p>
              <button type="button" className="btn btn-light" onClick={reset} disabled={busy || !edited}>{t("Reset")}</button>
              <button type="submit" disabled={busy}><span key={busy}>{busy ? t("Simulating...") : t("Simulate")}</span></button>
            </div>
          </section>
        </form>
      )}

      {form && !desktop && (
        <form className="sim-form" data-unsaved={changed > 0 || Boolean(simulation) || undefined} onSubmit={simulate} noValidate>
          <section className="card" aria-labelledby="fixed-heading">
            <h2 id="fixed-heading">{t("Your fixed values")}</h2>
            <p className="help">{t("From your assessment. The simulator does not change these.")}</p>
            <ul className="fixed-values">
              <li>{t("Age")}: {inputs.age} {t("years")}</li>
              <li>{t("Gender")}: {displayValue("gender", inputs.gender)}</li>
              <li>{t("Height")}: {inputs.height} cm</li>
              <li>{t("Blood pressure")}: {inputs.ap_hi}/{inputs.ap_lo} mmHg{mark("ap_hi", "ap_lo")}</li>
              <li>{t("Cholesterol")}: {displayValue("cholesterol", inputs.cholesterol)}{mark("cholesterol")}</li>
              <li>{t("Glucose")}: {displayValue("gluc", inputs.gluc)}{mark("gluc")}</li>
            </ul>
          </section>

          <section className="card" aria-labelledby="change-heading">
            <h2 id="change-heading">{t("Lifestyle changes to try")}</h2>
            <div className="field-grid">
              {LIFESTYLE.map((item) => (inputs[item.amount] == null ? (
                <div className="field" key={item.flag}>
                  <YesNoField name={item.flag} label={item.label} form={form} fields={fields} onChange={change} />
                  <Compared name={item.flag} form={form} inputs={inputs} />
                </div>
              ) : (
                <div className="field" key={item.amount}>
                  <label htmlFor={item.amount}>{t(item.amountLabel)}</label>
                  <input id={item.amount} name={item.amount} type="number" inputMode="numeric" value={form[item.amount]}
                    onChange={change} {...described(fields, item.amount, `${item.amount}-original`)} />
                  <Compared name={item.amount} form={form} inputs={inputs} />
                  <FieldError fields={fields} name={item.amount} />
                </div>
              )))}
              <div className="field">
                <label htmlFor="weight">{t("Weight (kg)")}</label>
                <input id="weight" name="weight" type="number" inputMode="decimal" value={form.weight} onChange={change}
                  {...described(fields, "weight", "weight-original")} />
                <Compared name="weight" form={form} inputs={inputs} />
                <FieldError fields={fields} name="weight" />
              </div>
            </div>
            <p className="help">{t(MODEL_NOTE)}</p>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
            <div className="submit-row">
              <button type="submit" disabled={busy}>{busy ? t("Simulating...") : t("Simulate")}</button>
            </div>
          </section>
        </form>
      )}

      {simulation && (
        <section className={desktop ? "sim-result sim-wide" : "sim-result"} aria-labelledby="sim-heading" ref={comparison}>
          <h2 id="sim-heading" ref={heading} tabIndex={-1}>{t("Simulation result")}</h2>
          <div role="status">
            {outdated && (
              <p className="outdated"><Icon name="alert" size={18} />{t("You changed the values after this simulation. Press Simulate to update the result.")}</p>
            )}
          </div>
          <div className={desktop ? "card card-dark compare" : "card compare"} key={run}>
            <div className="compare-side">
              <h3 className="compare-caption">{t("Your assessment")}</h3>
              <RiskGauge places={1} percent={simulation.original.shown_percent} category={simulation.original.risk_category} size="small" {...(desktop && { size: "large", detailed: true, from: simulation.original.shown_percent })} />
            </div>
            <span className="compare-arrow" aria-hidden="true"><Icon name="right" size={28} /></span>
            <div className="compare-side">
              <h3 className="compare-caption">{t("What-if scenario")}</h3>
              <RiskGauge places={1} percent={simulation.simulated.shown_percent} category={simulation.simulated.risk_category} size="small"
                {...(desktop && { size: "large", detailed: true, from: simulation.original.shown_percent })} />
            </div>
            {desktop ? <><Difference points={points} same={same} /><ChangedValues inputs={inputs} changes={sentChanges} /></> : <>
            <p className={`delta ${points < 0 ? "delta-down" : points > 0 ? "delta-up" : ""}`}>{changeSentence(points, same)}</p>
            <ul className="fixed-values" aria-label={t("Values changed in this scenario")}>
              {Object.entries(sentChanges).map(([name, value]) => (
                <li key={name}>{t(LABELS[name])}: {t("{first} to {last}", { first: displayValue(name, inputs[name]), last: displayValue(name, value) })}</li>
              ))}
            </ul></>}
            {/* From the API, in the language of the reply: why these changes left the estimate as it was. */}
            {narrative.unchanged_reasons?.length > 0 && <p className="help">{narrative.unchanged_reasons.join(" ")}</p>}
            <p className="help">
              {t("Both estimates use the current model. This shows how it reacts to different values, not what would happen in real life.")}
              {simulation.saved_percent != null && ` ${t("Your saved result was {saved}%. It was made before the effect of smoking was added, so it is calculated again here.", { saved: simulation.saved_percent.toFixed(1) })}`}
              {simulation.saved_percent == null && ` ${t("Shown to one decimal place, rounded down. Your result page shows {percent}%.", { percent: simulation.original.risk_percent })}`}
            </p>
          </div>

          <div className="sim-explain">
            {desktop ? <>{meaning}{factors}{next}</> : <>{factors}{meaning}{next}</>}
          </div>

        </section>
      )}
    </>
  );
}
