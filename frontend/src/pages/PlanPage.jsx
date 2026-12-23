// UC-1000 View Personalised Health Action Plan (Figure 3.31), as a day-by-day calendar (CHANGES.md #25).
import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import { Link, useLocation } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PlanCalendar from "../components/PlanCalendar.jsx";
import { formatDateTime } from "../format.js";
import useMedia from "../useMedia.js";
import "./PlanPage.css";
import Skeleton from "../components/Skeleton.jsx";

const NO_PLAN_YET = "No health action plan yet.";
const WAIT = "(this can take up to 45 seconds)";

function daysPlanned(calendar) {
  return calendar.weeks.reduce((total, week) => total + week.days.length, 0);
}

export default function PlanPage() {
  // A1: values sent from the What-If simulator replace the assessment values.
  const lifestyle = useLocation().state?.lifestyle;
  const [plan, setPlan] = useState(null);
  const [disclaimer, setDisclaimer] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [noAssessment, setNoAssessment] = useState("");
  const [loadError, setLoadError] = useState(""); // a plan may exist, so no "Generate" button that would replace it
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [riskCategory, setRiskCategory] = useState("");
  const [length, setLength] = useState(7);
  const [busy, setBusy] = useState("");
  const desktop = useMedia("(min-width: 1101px)");

  useEffect(() => {
    apiRequest("/action-plan")
      .then((data) => {
        setPlan(data.plan);
        setDisclaimer(data.disclaimer);
      })
      .catch((err) => {
        if (err.message === NO_PLAN_YET) setNotice(err.message);
        else if (err.status === 404) setNoAssessment(err.message);
        else setLoadError(err.message);
      })
      .finally(() => setLoaded(true));
  }, []);

  async function request(path, body, waitingText) {
    if (busy) return;
    setBusy(waitingText);
    setError("");
    setRiskCategory("");
    try {
      const data = await apiRequest(path, { method: "POST", body });
      setPlan(data.plan);
      setDisclaimer(data.disclaimer);
      setNotice("");
    } catch (err) {
      setError(err.message);
      if (err.status === 503 && err.data?.risk_category) setRiskCategory(err.data.risk_category);
    } finally {
      setBusy("");
    }
  }

  function generate() {
    request("/action-plan", lifestyle ? { length, lifestyle } : { length }, `Generating your plan... ${WAIT}`);
  }

  const generating = busy.startsWith("Generating your plan");
  const createForm = (
    <div className="plan-create-body">
      {lifestyle && <p className="chip">Using your What-If values.</p>}
      {notice && <p className="help">{notice}</p>}
      {plan && <p className="help plan-replace">{desktop && <Icon name="alert" size={18} />}A new plan replaces this one. Your ticks do not carry over.</p>}
      <fieldset className="plan-length">
        <legend>Plan length</legend>
        {desktop ? (
          <>
            <div className="segments">
              {[7, 30].map((days) => (
                <label key={days}>
                  <input type="radio" name="length" checked={length === days} onChange={() => setLength(days)} />{days}-day plan
                </label>
              ))}
            </div>
            <p className="help">The 30-day plan is built one week at a time.</p>
          </>
        ) : (
          <>
            <label className="choice">
              <input type="radio" name="length" checked={length === 7} onChange={() => setLength(7)} /> 7-day plan
            </label>
            <label className="choice">
              <input type="radio" name="length" checked={length === 30} onChange={() => setLength(30)} /> 30-day plan
              (built one week at a time)
            </label>
          </>
        )}
      </fieldset>
      <div className="submit-row">
        <button type="button" onClick={generate} disabled={Boolean(busy)}>
          {generating ? busy : plan ? "Generate a new plan" : "Generate my plan"}
        </button>
      </div>
      {busy && <span className="busy-bar" aria-hidden="true" />}
    </div>
  );
  const problem = (
    <>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{error}</p>}
      {riskCategory && <p>Your risk category: {riskCategory}</p>}
    </>
  );

  const calendar = plan?.calendar;
  const planned = calendar ? daysPlanned(calendar) : 0;
  const nextWeek = calendar && calendar.length === 30 && planned < 30 ? calendar.weeks.length + 1 : null;

  return (
    <>
      <PageHeader icon="calendar" title="Health Action Plan" lead="A day-by-day plan based on your latest result and lifestyle.">
        {plan && <span className="plan-generated">Generated: {formatDateTime(plan.generated_at)}</span>}
        {calendar && <span className="chip">{calendar.length}-day plan{nextWeek && `, ${planned} days ready`}</span>}
      </PageHeader>

      <span role="status" className="visually-hidden">{busy}</span>
      {!loaded && <Skeleton lines={6} />}
      {noAssessment && (
        <>
          <p role="alert">{noAssessment}</p>
          <p><Link className="btn btn-primary" to="/assessment">New Assessment</Link></p>
        </>
      )}

      {loadError && (
        <p role="alert" className="form-error"><Icon name="alert" size={18} />{loadError} Reload the page to try again.</p>
      )}

      {/* No plan yet: making one is the main action. */}
      {loaded && !noAssessment && !loadError && !plan && (
        <section className="card plan-create" aria-label="Create a plan">
          {createForm}
          {problem}
        </section>
      )}

      {plan && (
        <article className="plan">
          <p className="help plan-note">
            <span>{disclaimer}</span> Ask a doctor before you start new exercise, and stop if you feel dizzy, breathless
            or have chest pain.
          </p>
          {problem}
          {calendar ? (
            <>
              {/* key: a new plan starts fresh instead of keeping the old plan's ticks */}
              <PlanCalendar key={plan.generated_at} plan={plan} />
              {nextWeek && (
                <div className="submit-row">
                  <button type="button" disabled={Boolean(busy)}
                    onClick={() => request("/action-plan/next-week", {}, `Generating Week ${nextWeek}... ${WAIT}`)}>
                    {busy.startsWith("Generating Week") ? busy : `Generate Week ${nextWeek}`}
                  </button>
                </div>
              )}
            </>
          ) : (
            // Older plans were saved as text; show them as Markdown (raw HTML is not rendered).
            <div className="card"><Markdown>{plan.plan_text}</Markdown></div>
          )}
          {/* A plan exists: it comes first, and replacing it is a folded option underneath. */}
          <details className="card plan-create plan-new" open={generating}>
            <summary>Make a new plan</summary>
            {createForm}
          </details>
        </article>
      )}
    </>
  );
}
