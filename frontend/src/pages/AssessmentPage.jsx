// UC-200 Perform Risk Assessment: the input form (Figure 3.28, Table 3.35).
import { useEffect, useState } from "react";
import { rich, t } from "../i18n.jsx";
import { Link, useNavigate } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import FieldError from "../components/FieldError.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Icon from "../components/Icon.jsx";
import Modal from "../components/Modal.jsx";
import { described, estimatedNames, formatDate, formatDay } from "../format.js";
import { planStatus } from "../components/PlanCalendar.jsx";
import useMedia from "../useMedia.js";
import { scrollBehavior } from "../motion.js";
import "./AssessmentPage.css";

const NUMBER_FIELDS = ["age", "height", "weight", "ap_hi", "ap_lo", "cholesterol", "gluc",
  "cigarettes_per_day", "drinks_per_week", "activity_minutes"];
const EMPTY = { age: "", gender: "", height: "", weight: "", ap_hi: "", ap_lo: "",
  cholesterol: "", gluc: "", cigarettes_per_day: "", drinks_per_week: "", activity_minutes: "" };

/** Form values as the API expects them; empty fields stay "" so the API names them. */
function toBody(form) {
  const body = { ...form };
  for (const name of NUMBER_FIELDS) {
    if (form[name] !== "" && form[name] !== "unknown") body[name] = Number(form[name]);
  }
  return body;
}

function bmiOf(form) {
  const height = Number(form.height) / 100;
  const weight = Number(form.weight);
  return height > 0 && weight > 0 ? (weight / (height * height)).toFixed(2) : null;
}

/** help: text under this box. helpId: a text shared with the box beside it. */
function NumberField({ name, label, unit, help, helpId, form, fields, onChange, disabled = false }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}{unit && <span className="label-unit"> ({unit})</span>}</label>
      <input id={name} name={name} type="number" inputMode="decimal" disabled={disabled}
        value={form[name] === "unknown" ? "" : form[name]} onChange={onChange}
        {...described(fields, name, help && `${name}-help`, helpId)} />
      {help && <small id={`${name}-help`} className="help">{help}</small>}
      <FieldError fields={fields} name={name} />
    </div>
  );
}

function LevelField({ name, label, form, fields, onChange }) {
  const unknown = form[name] === "unknown";
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select id={name} name={name} value={form[name]} onChange={onChange}
        {...described(fields, name, unknown && `${name}-help`, "level-help")}>
        <option value="">{t("Choose...")}</option>
        <option value="1">{t("Normal")}</option>
        <option value="2">{t("Above normal")}</option>
        <option value="3">{t("Well above normal")}</option>
        <option value="unknown">{t("I don't know")}</option>
      </select>
      {unknown && <small id={`${name}-help`} className="help">{t("\"Normal\" will be used and your result will be marked as estimated.")}</small>}
      <FieldError fields={fields} name={name} />
    </div>
  );
}

export default function AssessmentPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [lastDate, setLastDate] = useState(null);
  const [openPlan, setOpenPlan] = useState(null); // a plan that is still running and that a new result would make read-only

  useEffect(() => {
    // Header status only, so a failed request just leaves it out.
    apiRequest("/history").then((data) => setLastDate(data.predictions?.[0]?.prediction_date ?? "")).catch(() => {});
    apiRequest("/action-plan").then(({ plan }) => {
      const status = plan && planStatus(plan);
      if (status && status.state !== "ended" && !status.finished) setOpenPlan(status);
    }).catch(() => {});
  }, []);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false); // the last question before an unfinished plan becomes read-only
  const desktop = useMedia("(min-width: 1101px)");

  // Desktop: a message goes away once its field is edited. The API checks everything again on submit.
  function clearErrors(...names) {
    if (!desktop || !names.some((name) => fields[name])) return;
    const left = Object.fromEntries(Object.entries(fields).filter(([name]) => !names.includes(name)));
    setFields(left);
    if (Object.keys(left).length === 0) setError("");
  }

  // Desktop: go to the first field with a problem, because it can be above the visible part of the page.
  function showFirstError(wrong) {
    const field = document.getElementById(Object.keys(EMPTY).find((name) => wrong[name]));
    if (!desktop || !field) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView?.({ block: "center", behavior: scrollBehavior() });
  }

  function change(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
    // "Diastolic cannot be higher than systolic" is about both numbers, so either one can put it right.
    clearErrors(...(event.target.name === "ap_hi" ? ["ap_hi", "ap_lo"] : [event.target.name]));
  }

  // "I don't know" (CHANGES.md #23): the backend uses typical values and marks the result as estimated.
  const bpUnknown = form.ap_hi === "unknown";
  function toggleBpUnknown(event) {
    const value = event.target.checked ? "unknown" : "";
    setForm({ ...form, ap_hi: value, ap_lo: value });
    clearErrors("ap_hi", "ap_lo");
  }

  async function submit(confirmed) {
    if (busy) return;
    setAsking(false);
    setBusy(true);
    setError("");
    setFields({});
    try {
      // The API checks the answers first, so nobody is asked about their plan because of a form that cannot be sent yet.
      if (openPlan && !confirmed) {
        await apiRequest("/predict?check=1", { method: "POST", body: toBody(form) });
        setBusy(false);
        setAsking(true);
        return;
      }
      const result = await apiRequest("/predict", { method: "POST", body: toBody(form) });
      navigate(`/result/${result.prediction_id}`, { state: { result, user_id: user.user_id } });
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
      setBusy(false);
      showFirstError(err.fields || {});
    }
  }

  const estimated = Object.keys(form).filter((name) => form[name] === "unknown");
  const bmi = bmiOf(form);
  const shared = { form, fields, onChange: change };

  return (
    <>
      <PageHeader icon="plus" title={t("New Assessment")} lead={t("Three short sections: about you, health measurements and lifestyle.")}>
        {lastDate && <span className="chip">{t("Last assessment")}: {formatDate(lastDate)}</span>}
        {lastDate === "" && <span className="chip">{t("Your first assessment")}</span>}
      </PageHeader>

      {openPlan && (
        <div role="note" className="plan-warning">
          <Icon name="alert" />
          <p>
            <b>{openPlan.last ? t("Your health plan runs until {date}.", { date: formatDay(openPlan.last) }) : t("You have a saved health plan.")}</b>{" "}
            {t("Once you submit this form, that plan becomes read-only. You can still open it in Plan History, but you cannot tick more tasks or add weeks.")}
          </p>
          <Link className="btn btn-light" to="/plan">{t("Back to My Plan")}</Link>
        </div>
      )}

      <form className="assessment-form" data-unsaved={Object.values(form).some(Boolean) || undefined} onSubmit={(event) => { event.preventDefault(); submit(false); }} noValidate>
        <section className="card form-section" aria-labelledby="about-heading">
          <h2 id="about-heading"><span className="step-num" aria-hidden="true">1</span>{t("About you")}</h2>
          <div className="field-grid">
            <NumberField name="age" label={t("Age")} unit={t("years")} help={t("Adults aged 18 to 100.")} {...shared} />
            <div className="field">
              <label htmlFor="gender">{t("Gender")}</label>
              <select id="gender" name="gender" value={form.gender} onChange={change} {...described(fields, "gender")}>
                <option value="">{t("Choose...")}</option>
                <option value="male">{t("Male")}</option>
                <option value="female">{t("Female")}</option>
              </select>
              <FieldError fields={fields} name="gender" />
            </div>
            <NumberField name="height" label={t("Height")} unit="cm" {...shared} />
            <NumberField name="weight" label={t("Weight")} unit="kg" {...shared} />
          </div>
          {/* Always there, so the cards do not change height while the user types. */}
          <p className={bmi ? "bmi-note" : "bmi-note bmi-empty"}>
            {/* The key makes the text fade when it changes between the two states, not on every number typed. */}
            <span key={bmi ? "value" : "empty"} className="bmi-text">{bmi ? `${t("Your BMI")}: ` : t("BMI: enter height and weight")}</span>
            {bmi && <span className="bmi-value">{bmi}</span>}
          </p>
        </section>

        <section className="card form-section" aria-labelledby="health-heading">
          <h2 id="health-heading"><span className="step-num" aria-hidden="true">2</span>{t("Health measurements")}</h2>
          <div className="field-group" role="group" aria-label={t("Blood pressure")}>
            <div className="field-grid">
              <NumberField name="ap_hi" label={t("Systolic blood pressure")} unit="mmHg" disabled={bpUnknown} helpId="bp-help" {...shared} />
              <NumberField name="ap_lo" label={t("Diastolic blood pressure")} unit="mmHg" disabled={bpUnknown} helpId="bp-help" {...shared} />
            </div>
            <small id="bp-help" className="help">
              {t("The two numbers in a reading, e.g. 120/80: systolic is the first, diastolic the second.")}
            </small>
            <div className="unknown-row">
              <label className="check-chip">
                <input type="checkbox" checked={bpUnknown} onChange={toggleBpUnknown} aria-describedby="bp-unknown-help" /> {t("I don't know my blood pressure")}
              </label>
              <small id="bp-unknown-help" className="help">{t("A typical value (120/80) will be used and your result will be marked as estimated.")}</small>
            </div>
          </div>
          <div className="field-group" role="group" aria-label={t("Cholesterol and glucose")}>
            <div className="field-grid">
              <LevelField name="cholesterol" label={t("Cholesterol level")} {...shared} />
              <LevelField name="gluc" label={t("Glucose level")} {...shared} />
            </div>
            <small id="level-help" className="help">{t("If you are unsure, choose \"I don't know\" and ask for a check at a clinic.")}</small>
          </div>
        </section>

        <section className="card form-section" aria-labelledby="life-heading">
          <h2 id="life-heading"><span className="step-num" aria-hidden="true">3</span>{t("Lifestyle")}</h2>
          <div className="field-grid field-grid-3">
            <NumberField name="cigarettes_per_day" label={t("Cigarettes per day")} help={t("Enter 0 if you do not smoke.")} {...shared} />
            <NumberField name="drinks_per_week" label={t("Alcoholic drinks per week")}
              help={t("One drink = a can of beer, a glass of wine or a shot. Enter 0 if you do not drink.")} {...shared} />
            <NumberField name="activity_minutes" label={t("Moderate exercise")} unit={t("minutes per week")}
              help={t("Activities like brisk walking or cycling. 150 minutes or more a week counts as active (WHO guideline).")}
              {...shared} />
          </div>
          <p className="help">{t("Cigarettes per day change the score. For alcohol the model uses only Yes or No, and for exercise only whether you reach 150 minutes a week. Your amounts also personalise the written advice.")}</p>
        </section>

        <div className="submit-row assess-submit">
          <div>
            {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
            <p className="help">
              {estimated.length > 0 && <span className="estimated-note">{rich("<b>Estimated inputs:</b> typical values will stand in for {names}.", { names: estimatedNames(estimated) })} </span>}
              {t("Your result is an estimate, not a medical diagnosis.")}{" "}
              {rich("Some answers go to DeepSeek, an AI company, to write the explanation. <link>Privacy Notice</link>", {}, { link: (words) => <Link to="/privacy">{words}</Link> })}
            </p>
          </div>
          <button type="submit" id="predict" disabled={busy}>{busy ? t("Analysing... (this can take up to 10 seconds)") : t("Predict Risk")}</button>
        </div>
      </form>

      {asking && (
        <Modal labelledBy="leave-plan" returnTo="predict" onClose={() => setAsking(false)} className="modal-small">
          <h2 id="leave-plan">{t("Start a new assessment?")}</h2>
          <p>
            {openPlan.last && <>{t("Your health plan runs until {date}.", { date: formatDay(openPlan.last) })}{" "}</>}
            {t("After this assessment it becomes read-only. You can still open it in Plan History, but you cannot tick more tasks or add weeks.")}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-light" data-first onClick={() => setAsking(false)}>{t("Keep Current Plan")}</button>
            <button type="button" onClick={() => submit(true)}>{t("Submit Assessment")}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
