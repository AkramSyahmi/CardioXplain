// One plan of an older result, with the assessment it was made from (UC-1000, CHANGES.md #122). Read-only.
import { useEffect, useState } from "react";
import { t } from "../i18n.jsx";
import Markdown from "react-markdown";
import { Link, Navigate, useParams } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PlanCalendar, { hasTicks, planStatus, ticksKey } from "../components/PlanCalendar.jsx";
import { categoryClass } from "../components/RiskGauge.jsx";
import Skeleton from "../components/Skeleton.jsx";
import StatTile from "../components/StatTile.jsx";
import TranslationNote from "../components/TranslationNote.jsx";
import { formatDate, formatDateTime, formatDay, valueWithUnit } from "../format.js";
import usePlanTranslation from "../usePlanTranslation.js";
import "./PlanPage.css";
import "./PlanHistoryPage.css";

/** The saved answers as [name, label, value]. Old records have only Yes or No for the habits. */
function answersOf(inputs) {
  const plain = [["age", "Age"], ["gender", "Gender"], ["height", "Height"], ["weight", "Weight"], ["bmi", "Body mass index (BMI)"],
    ["ap_hi", "Systolic blood pressure"], ["ap_lo", "Diastolic blood pressure"], ["cholesterol", "Cholesterol level"], ["gluc", "Glucose level"]]
    .map(([name, label]) => [name, label, valueWithUnit(name, name === "bmi" ? Number(inputs.bmi).toFixed(1) : inputs[name])]);
  const habits = [["smoke", "Smoking", "cigarettes_per_day", "Cigarettes per day"], ["alco", "Alcohol intake", "drinks_per_week", "Alcoholic drinks per week"]]
    .map(([name, label, amount, amountLabel]) => (inputs[amount] == null ? [name, label, valueWithUnit(name, inputs[name])] : [name, amountLabel, inputs[amount]]));
  const minutes = inputs.activity_minutes;
  return [...plain, ...habits, ["active", "Physical activity", minutes == null ? valueWithUnit("active", inputs.active) : `${minutes} ${t("min a week")}`]];
}

/** What is known about the ticks: a number from this browser, or plainly nothing. Never "0" as a guess. */
function ProgressTile({ plan }) {
  const label = t("Your progress");
  if (!plan.calendar) return <StatTile label={label} value={t("No daily tasks")} note={t("This older plan has no tasks to tick.")}><span className="stat-text">{t("No daily tasks")}</span></StatTile>;
  if (!hasTicks(ticksKey(plan))) {
    return (
      <StatTile label={label} value={t("Not available")} note={t("This browser has no record of your ticks. It does not mean that nothing was done.")}>
        <span className="stat-text">{t("Not available")}</span>
      </StatTile>
    );
  }
  const { done, total } = planStatus(plan);
  return (
    <StatTile label={label} value={t("{done} of {total} tasks done", { done, total })} note={t("Tasks ticked in this browser")}>
      <span>{done}<span className="unit">/{total}</span></span>
    </StatTile>
  );
}

function PreviousPlan({ id }) {
  const [data, setData] = useState(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const translation = usePlanTranslation(plan, setPlan, undefined, `/action-plan/${id}`);

  useEffect(() => {
    let current = true;
    apiRequest(`/action-plan/${id}`)
      .then((reply) => { if (current) { setData(reply); setPlan(reply.is_latest ? null : reply.plan); } })
      .catch((err) => current && setError(err.message));
    return () => { current = false; };
  }, [id]);

  if (data?.is_latest) return <Navigate to="/plan" replace />; // the active plan has one home

  const calendar = plan?.calendar;
  const days = calendar?.weeks.flatMap((week) => week.days) ?? [];
  const result = data?.assessment;
  const estimated = result?.estimated_fields ?? [];

  return (
    <>
      <PageHeader icon="calendar" title={t("Previous Health Plan")}
        lead={<><Link to="/plan/history">{t("Plan History")}</Link>{plan && <> › {t("Generated")} {formatDateTime(plan.generated_at)}</>}</>}>
        {plan && <Link className="btn btn-light" to={`/result/${id}`}>{t("View Assessment Result")}</Link>}
      </PageHeader>
      {error && (
        <div className="empty">
          <p role="alert">{t(error)}</p>
          <p><Link className="btn btn-primary" to="/plan/history">{t("Plan History")}</Link></p>
        </div>
      )}
      {!data && !error && <Skeleton lines={6} />}
      {plan && (
        <article className="plan">
          <div role="note" className="plan-previous">
            <p><b>{t("This is a previous plan, so it is read-only.")}</b> {t("It was made for an older result. Your Health Action Plan page follows your latest assessment.")}</p>
            <Link className="btn btn-light" to="/plan">{t("Go to Health Action Plan")}</Link>
          </div>
          {plan.from_simulation && (
            <p role="note" className="plan-old">
              <Icon name="alert" />
              <span>{t("This plan was made from values you tried in the What-If Simulator, not from your assessment, so it can miss advice that is important for you.")}</span>
            </p>
          )}
          <ul className="stats plan-facts" aria-label={t("About this plan")}>
            <StatTile label={t("Assessment result")} value={`${result.risk_percent}%, ${t(result.risk_category)}`} note={formatDate(result.prediction_date)}>
              <span>{result.risk_percent}<span className="unit">%</span></span>
              <span className={`chip ${categoryClass(result.risk_category)}`}>{t(result.risk_category)}</span>
            </StatTile>
            <StatTile label={t("Plan")} value={calendar ? t("{days}-day plan", { days: calendar.length }) : t("Text plan")}
              note={calendar && <>{t("{first} to {last}", { first: formatDay(days[0].date), last: formatDay(days.at(-1).date) })}
                {days.length < calendar.length && <><br />{t("{n} of {total} days were generated.", { n: days.length, total: calendar.length })}</>}</>}>
              <span className="stat-text">{calendar ? t("{days}-day plan", { days: calendar.length }) : t("Text plan")}</span>
            </StatTile>
            <ProgressTile plan={plan} />
          </ul>
          <details className="card plan-answers">
            <summary>{t("Answers used for this plan")}</summary>
            <dl>
              {answersOf(result.inputs).map(([name, label, value]) => (
                <div key={name}>
                  <dt>{t(label)}</dt>
                  <dd>{value}{estimated.includes(name) && <small> ({t("estimated")})</small>}</dd>
                </div>
              ))}
            </dl>
          </details>
          <p className="help plan-note">
            <span>{t(data.disclaimer)}</span> {t("Ask a doctor before you start new exercise, and stop if you feel dizzy, breathless or have chest pain.")}
          </p>
          <TranslationNote {...translation} />
          {calendar ? <PlanCalendar plan={plan} readOnly />
            : <div className="card"><Markdown disallowedElements={["img", "a"]} unwrapDisallowed>{plan.plan_text}</Markdown></div>}
        </article>
      )}
    </>
  );
}

/** key: another plan starts fresh, without the ticks and open days of the one before. */
export default function PreviousPlanPage() {
  const id = Number(useParams().id); // only a number may become part of the API address
  return <PreviousPlan key={id} id={id} />;
}
