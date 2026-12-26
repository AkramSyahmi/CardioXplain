// UC-1000 View Personalised Health Action Plan (Figure 3.31), as a day-by-day calendar (CHANGES.md #25).
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n.jsx";
import Markdown from "react-markdown";
import { Link, useLocation } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import Icon from "../components/Icon.jsx";
import NextStep from "../components/NextStep.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PlanCalendar, { NextWeek, planStatus, saveTicks, ticksKey } from "../components/PlanCalendar.jsx";
import { formatDateTime, formatDay } from "../format.js";
import useMedia from "../useMedia.js";
import { scrollBehavior } from "../motion.js";
import "./PlanPage.css";
import Skeleton from "../components/Skeleton.jsx";
import TranslationNote from "../components/TranslationNote.jsx";
import usePlanTranslation from "../usePlanTranslation.js";

// What the user may ask the plan to pay more attention to. The backend checks again that it fits the assessment.
const FOCUS = { smoking: "Fewer cigarettes", alcohol: "Less alcohol", exercise: "More exercise" };
const NO_PLAN_YET = "No health action plan yet.";

function daysPlanned(calendar) {
  return calendar.weeks.reduce((total, week) => total + week.days.length, 0);
}

/** "Week 2 of 5", or "Week 1" for a 7-day plan. */
function weekName({ week, length }) {
  return length === 30 ? t("Week {week} of 5", { week }) : t("Week {week}", { week });
}

/** Desktop: while it works the button itself shows the status. It keeps the focus, and further clicks do nothing. */
function GenerateButton({ job, disabled, onClick, children, note = true }) {
  return (
    <button type="button" className={job ? "generate is-working" : "generate"} aria-disabled={Boolean(job)} disabled={disabled} onClick={onClick}>
      {job ? <span key="working">{t("Generating {week}", { week: weekName(job) })}{note && <small>{t("This can take up to 45 seconds")}</small>}</span> : <span key="ready">{children}</span>}
    </button>
  );
}

/** Desktop: what went wrong, beside the button that started it, with the next step that can really help. */
function Failure({ failed, retry }) {
  const box = useRef(null);
  useEffect(() => {
    box.current.scrollIntoView?.({ block: "nearest", behavior: scrollBehavior() });
  }, []);
  const { job, status, message, riskCategory } = failed;
  const unsure = status === 0 || (status >= 500 && status !== 503); // no proper answer: the server may still have saved it
  return (
    <div role="alert" className="plan-failed" ref={box}>
      <Icon name="alert" />
      <div>
        <strong>{unsure ? t("No answer for {week}.", { week: weekName(job) }) : t("{week} was not generated.", { week: weekName(job) })}</strong>
        <p>{t(message)}{status === 503 && job.replaces && ` ${t("Your current plan has not changed.")}`}
          {unsure && ` ${t("It may still have been saved. Reload the page to check before you try again.")}`}</p>
        {riskCategory && <p>{t("Your risk category")}: {t(riskCategory)}</p>}
      </div>
      {(status === 409 || unsure) && <button type="button" className="btn btn-light" onClick={() => window.location.reload()}>{t("Reload Page")}</button>}
      {(status === 0 || status >= 500) && <button type="button" className="btn btn-light" onClick={retry}>{t("Try Again")}</button>}
    </div>
  );
}

export default function PlanPage() {
  // A1: the What-If simulator suggests what to focus on, never values (CHANGES.md #114).
  // The browser keeps it for the Back button, so a suggestion from another account is left out.
  const { user } = useAuth();
  const sent = useLocation().state;
  const suggested = (sent?.user_id === user.user_id && sent.focus) || [];
  const [focus, setFocus] = useState([]); // chosen by the user, so nothing is ticked at first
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
  const translation = usePlanTranslation(plan, setPlan);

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
    card?.scrollIntoView?.({ block: fresh.kind === "new" ? "start" : "nearest", behavior: scrollBehavior() });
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
      // From the start this browser has a record of the ticks, so later "0 done" is a fact and not a guess.
      if (nextJob?.kind === "new" && data.plan.calendar) saveTicks(ticksKey(data.plan), []);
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
    request("/action-plan", focus.length ? { length, focus } : { length }, t("Generating your plan... (this can take up to 45 seconds)"),
      { kind: "new", week: 1, length, replaces: Boolean(plan) });
  }

  const generating = Boolean(busy) && job?.kind === "new";
  const failure = (kind) => desktop && failed?.job.kind === kind
    && <Failure failed={failed} retry={() => request(failed.path, failed.body, failed.waitingText, failed.job)} />;
  const createForm = (
    <div className="plan-create-body">
      {notice && <p className="help">{t(notice)}</p>}
      {plan && <p className="help plan-replace">{desktop && <Icon name="alert" size={18} />}{t("A new plan replaces this one for good: it is not kept in Plan History, and your ticks do not carry over.")}</p>}
      {suggested.length > 0 && (
        <fieldset className="plan-length plan-focus" disabled={desktop && Boolean(busy)}>
          <legend>{t("Focus (optional)")}</legend>
          {suggested.map((name) => (
            <label key={name} className="choice">
              <input type="checkbox" checked={focus.includes(name)}
                onChange={() => setFocus(focus.includes(name) ? focus.filter((other) => other !== name) : [...focus, name])} /> {t(FOCUS[name])}
            </label>
          ))}
          <p className="help">{t("Your plan always follows your saved assessment and its safety advice first.")}</p>
        </fieldset>
      )}
      <fieldset className="plan-length" disabled={desktop && Boolean(busy)}>
        <legend>{t("Plan length")}</legend>
        {desktop ? (
          <>
            <div className="segments">
              {[7, 30].map((days) => (
                <label key={days}>
                  <input type="radio" name="length" checked={length === days} onChange={() => setLength(days)} />{t("{days}-day plan", { days })}
                </label>
              ))}
            </div>
            <p className="help">{t("The 30-day plan is built one week at a time.")}</p>
          </>
        ) : (
          <>
            <label className="choice">
              <input type="radio" name="length" checked={length === 7} onChange={() => setLength(7)} /> {t("{days}-day plan", { days: 7 })}
            </label>
            <label className="choice">
              <input type="radio" name="length" checked={length === 30} onChange={() => setLength(30)} /> {t("{days}-day plan", { days: 30 })}{" "}
              ({t("built one week at a time")})
            </label>
          </>
        )}
      </fieldset>
      <div className="submit-row">
        {desktop ? (
          <GenerateButton job={job?.kind === "new" ? job : null} disabled={job?.kind === "next"} onClick={generate}>
            {plan ? t("Generate a new plan") : t("Generate my plan")}
          </GenerateButton>
        ) : (
          <button type="button" onClick={generate} disabled={Boolean(busy)}>
            {generating ? busy : plan ? t("Generate a new plan") : t("Generate my plan")}
          </button>
        )}
      </div>
      {failure("new")}
      {busy && !desktop && <span className="busy-bar" aria-hidden="true" />}
    </div>
  );
  const problem = !desktop && (
    <>
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      {riskCategory && <p>{t("Your risk category")}: {t(riskCategory)}</p>}
    </>
  );

  const calendar = plan?.calendar;
  const status = plan && planStatus(plan); // a new assessment is only suggested after the last day
  const planned = calendar ? daysPlanned(calendar) : 0;
  const nextWeek = calendar && calendar.length === 30 && planned < 30 ? calendar.weeks.length + 1 : null;

  return (
    <>
      <PageHeader icon="calendar" title={t("Health Action Plan")} lead={t("A day-by-day plan based on your latest result and lifestyle.")}>
        {plan && <span className="plan-generated">{t("Generated")}: {formatDateTime(plan.generated_at)}</span>}
        {calendar && <span className="chip">{t("{days}-day plan", { days: calendar.length })}{nextWeek && `, ${t("{n} days ready", { n: planned })}`}</span>}
        {loaded && !noAssessment && <Link className="btn btn-light" to="/plan/history">{t("Plan History")}</Link>}
      </PageHeader>

      <span role="status" className="visually-hidden">
        {desktop && job ? `${t("Generating {week}", { week: weekName(job) })}. ${t("This can take up to 45 seconds")}.` : desktop && fresh ? t("{week} is ready.", { week: weekName(fresh) }) : busy}
      </span>
      {!loaded && <Skeleton lines={6} />}
      {noAssessment && (
        <div className="empty">
          <p role="alert">{t(noAssessment)}</p>
          <p><Link className="btn btn-primary" to="/assessment">{t("New Assessment")}</Link></p>
        </div>
      )}

      {loadError && (
        <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(loadError)} {t("Reload the page to try again.")}</p>
      )}

      {/* No plan yet: making one is the main action. */}
      {loaded && !noAssessment && !loadError && !plan && (
        <section className="card plan-create" aria-label={t("Create a plan")}>
          {createForm}
          {problem}
        </section>
      )}

      {plan && (
        <article className="plan" ref={article}>
          <p className="help plan-note">
            <span>{t(disclaimer)}</span> {t("Ask a doctor before you start new exercise, and stop if you feel dizzy, breathless or have chest pain.")}
          </p>
          <TranslationNote {...translation} />
          {plan.from_simulation && (
            <p role="note" className="plan-old">
              <Icon name="alert" />
              <span>{t("This plan was made from values you tried in the What-If Simulator, not from your assessment, so it can miss advice that is important for you. Please make a new plan below.")}</span>
            </p>
          )}
          {problem}
          {status?.state === "ended" && (
            <NextStep title={t("Your plan has ended")}
              about={t("The last day was {date}. A new assessment gives you an up-to-date estimate. After it, this page follows your new result, and this plan stays in Plan History.", { date: formatDay(status.last) })}>
              <Link className="btn btn-primary" to="/assessment">{t("New Assessment")}</Link>
            </NextStep>
          )}
          {status?.state === "waiting" && <p className="plan-past">{t("Week {week} is over. Generate the next week to continue your plan.", { week: status.week })}</p>}
          {calendar ? (
            <>
              {/* key: a new plan starts fresh instead of keeping the old plan's ticks */}
              <PlanCalendar key={plan.generated_at} plan={plan} fresh={fresh} />
              {nextWeek && desktop && (
                <NextWeek key={nextWeek} ref={nextRow} calendar={calendar} week={nextWeek} working={job?.kind === "next"}>
                  <GenerateButton note={false} job={job?.kind === "next" ? job : null} disabled={job?.kind === "new"}
                    onClick={() => request("/action-plan/next-week", {}, t("Generating Week {week}... (this can take up to 45 seconds)", { week: nextWeek }),
                      { kind: "next", week: nextWeek, length: 30, replaces: true })}>
                    {t("Generate Week {week}", { week: nextWeek })}
                  </GenerateButton>
                  {failure("next")}
                </NextWeek>
              )}
              {nextWeek && !desktop && (
                <div className="submit-row">
                  <button type="button" disabled={Boolean(busy)}
                    onClick={() => request("/action-plan/next-week", {}, t("Generating Week {week}... (this can take up to 45 seconds)", { week: nextWeek }))}>
                    {busy && !generating ? busy : t("Generate Week {week}", { week: nextWeek })}
                  </button>
                </div>
              )}
            </>
          ) : (
            // Older plans were saved as text; show them as Markdown (raw HTML is not rendered).
            <div className="card"><Markdown disallowedElements={["img", "a"]} unwrapDisallowed>{plan.plan_text}</Markdown></div>
          )}
          {/* A plan exists: it comes first, and replacing it is a folded option underneath. */}
          <details className="card plan-create plan-new" open={generating || Boolean(failure("new"))}>
            <summary>{t("Make a new plan")}</summary>
            {createForm}
          </details>
        </article>
      )}
    </>
  );
}
