// UC-1000 View Personalised Health Action Plan (Figure 3.31), as a day-by-day calendar (CHANGES.md #25).
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { Link, useLocation } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PlanCalendar, { NextWeek } from "../components/PlanCalendar.jsx";
import { formatDateTime } from "../format.js";
import useMedia from "../useMedia.js";
import "./PlanPage.css";
import Skeleton from "../components/Skeleton.jsx";

const NO_PLAN_YET = "No health action plan yet.";
const WAIT = "(this can take up to 45 seconds)";

function daysPlanned(calendar) {
  return calendar.weeks.reduce((total, week) => total + week.days.length, 0);
}

/** "Week 2 of 5", or "Week 1" for a 7-day plan. */
function weekName({ week, length }) {
  return length === 30 ? `Week ${week} of 5` : `Week ${week}`;
}

/** Desktop: while it works the button itself shows the status. It keeps the focus, and further clicks do nothing. */
function GenerateButton({ job, disabled, onClick, children, note = true }) {
  return (
    <button type="button" className={job ? "generate is-working" : "generate"} aria-disabled={Boolean(job)} disabled={disabled} onClick={onClick}>
      {job ? <span key="working">Generating {weekName(job)}{note && <small>This can take up to 45 seconds</small>}</span> : <span key="ready">{children}</span>}
    </button>
  );
}

/** Desktop: what went wrong, beside the button that started it, with the next step that can really help. */
function Failure({ failed, retry }) {
  const box = useRef(null);
  useEffect(() => {
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    box.current.scrollIntoView?.({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, []);
  const { job, status, message, riskCategory } = failed;
  const unsure = status === 0 || (status >= 500 && status !== 503); // no proper answer: the server may still have saved it
  return (
    <div role="alert" className="plan-failed" ref={box}>
      <Icon name="alert" />
      <div>
        <strong>{unsure ? `No answer for ${weekName(job)}.` : `${weekName(job)} was not generated.`}</strong>
        <p>{message}{status === 503 && job.replaces && " Your current plan has not changed."}
          {unsure && " It may still have been saved. Reload the page to check before you try again."}</p>
        {riskCategory && <p>Your risk category: {riskCategory}</p>}
      </div>
      {(status === 409 || unsure) && <button type="button" className="btn btn-light" onClick={() => window.location.reload()}>Reload Page</button>}
      {(status === 0 || status >= 500) && <button type="button" className="btn btn-light" onClick={retry}>Try Again</button>}
    </div>
  );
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
  const [job, setJob] = useState(null); // what is being generated: { kind: "new" | "next", week, length, replaces }
  const [failed, setFailed] = useState(null); // the last request that failed, kept so it can be sent again
  const [fresh, setFresh] = useState(null); // desktop: the week that just arrived
  const article = useRef(null);
  const nextRow = useRef(null);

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

  // Desktop: bring a new week into view.
  useEffect(() => {
    if (!fresh) return;
    const card = article.current.querySelectorAll(".week-card")[fresh.week - 1];
    // The button that was clicked is gone, so the focus goes to the new week, unless it is already somewhere else.
    if (fresh.kind === "new" || document.activeElement === document.body) card?.querySelector("h2").focus({ preventScroll: true });
    if (!fresh.follow) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView?.({ block: fresh.kind === "new" ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
  }, [fresh]);

  async function request(path, body, waitingText, nextJob) {
    if (busy) return;
    setBusy(waitingText);
    setJob(nextJob);
    setFailed(null);
    setFresh(null);
    setError("");
    setRiskCategory("");
    try {
      const data = await apiRequest(path, { method: "POST", body });
      setPlan(data.plan);
      setDisclaimer(data.disclaimer);
      setNotice("");
      if (desktop) {
        // Someone who scrolled away to read is not pulled back for an extra week; a new plan replaces the whole page.
        const row = nextRow.current?.getBoundingClientRect();
        setFresh({ ...nextJob, week: data.plan.calendar?.weeks.length ?? nextJob.week, follow: nextJob.kind === "new" || Boolean(row && row.bottom > 0 && row.top < window.innerHeight) });
      }
    } catch (err) {
      setFailed({ path, body, waitingText, job: nextJob, status: err.status, message: err.message, riskCategory: err.status === 503 && err.data?.risk_category });
      setError(err.message);
      if (err.status === 503 && err.data?.risk_category) setRiskCategory(err.data.risk_category);
    } finally {
      setBusy("");
      setJob(null);
    }
  }

  function generate() {
    request("/action-plan", lifestyle ? { length, lifestyle } : { length }, `Generating your plan... ${WAIT}`,
      { kind: "new", week: 1, length, replaces: Boolean(plan) });
  }

  const generating = busy.startsWith("Generating your plan");
  const failure = (kind) => desktop && failed?.job.kind === kind
    && <Failure failed={failed} retry={() => request(failed.path, failed.body, failed.waitingText, failed.job)} />;
  const createForm = (
    <div className="plan-create-body">
      {lifestyle && <p className="chip">Using your What-If values.</p>}
      {notice && <p className="help">{notice}</p>}
      {plan && <p className="help plan-replace">{desktop && <Icon name="alert" size={18} />}A new plan replaces this one. Your ticks do not carry over.</p>}
      <fieldset className="plan-length" disabled={desktop && Boolean(busy)}>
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
        {desktop ? (
          <GenerateButton job={job?.kind === "new" ? job : null} disabled={job?.kind === "next"} onClick={generate}>
            {plan ? "Generate a new plan" : "Generate my plan"}
          </GenerateButton>
        ) : (
          <button type="button" onClick={generate} disabled={Boolean(busy)}>
            {generating ? busy : plan ? "Generate a new plan" : "Generate my plan"}
          </button>
        )}
      </div>
      {failure("new")}
      {busy && !desktop && <span className="busy-bar" aria-hidden="true" />}
    </div>
  );
  const problem = !desktop && (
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

      <span role="status" className="visually-hidden">
        {desktop && job ? `Generating ${weekName(job)}. This can take up to 45 seconds.` : desktop && fresh ? `${weekName(fresh)} is ready.` : busy}
      </span>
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
        <article className="plan" ref={article}>
          <p className="help plan-note">
            <span>{disclaimer}</span> Ask a doctor before you start new exercise, and stop if you feel dizzy, breathless
            or have chest pain.
          </p>
          {problem}
          {calendar ? (
            <>
              {/* key: a new plan starts fresh instead of keeping the old plan's ticks */}
              <PlanCalendar key={plan.generated_at} plan={plan} fresh={fresh} />
              {nextWeek && desktop && (
                <NextWeek key={nextWeek} ref={nextRow} calendar={calendar} week={nextWeek} working={job?.kind === "next"}>
                  <GenerateButton note={false} job={job?.kind === "next" ? job : null} disabled={job?.kind === "new"}
                    onClick={() => request("/action-plan/next-week", {}, `Generating Week ${nextWeek}... ${WAIT}`,
                      { kind: "next", week: nextWeek, length: 30, replaces: true })}>
                    Generate Week {nextWeek}
                  </GenerateButton>
                  {failure("next")}
                </NextWeek>
              )}
              {nextWeek && !desktop && (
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
          <details className="card plan-create plan-new" open={generating || Boolean(failure("new"))}>
            <summary>Make a new plan</summary>
            {createForm}
          </details>
        </article>
      )}
    </>
  );
}
