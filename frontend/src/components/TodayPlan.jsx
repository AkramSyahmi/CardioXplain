// "Today's plan": today's tasks from the calendar health plan, ticked in the same place as the Plan page.
import { useEffect, useState } from "react";
import { t } from "../i18n.jsx";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import { formatDay } from "../format.js";
import Icon from "./Icon.jsx";
import { BLOCKS, TYPE_NAMES, loadTicks, saveTicks, ticksKey } from "./PlanCalendar.jsx";
import "./TodayPlan.css";
import Skeleton from "./Skeleton.jsx";
import TranslationNote from "./TranslationNote.jsx";
import usePlanTranslation from "../usePlanTranslation.js";

const PREVIEW = 3; // the rest are one click away; the whole week is on the Plan page

function todayIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function TodayPlan() {
  const [plan, setPlan] = useState(undefined); // undefined = loading, null = no plan
  const [failed, setFailed] = useState(false);
  const [doneAtStart, setDoneAtStart] = useState(new Set()); // so a task you tick now stays in view
  const [showAll, setShowAll] = useState(false);
  const [ticks, setTicks] = useState(new Set());
  const translation = usePlanTranslation(plan, setPlan, todayIso());

  useEffect(() => {
    apiRequest("/action-plan")
      .then((data) => {
        setPlan(data.plan);
        if (data.plan?.calendar) {
          const saved = loadTicks(ticksKey(data.plan));
          setTicks(saved);
          setDoneAtStart(saved);
        }
      })
      .catch((err) => (err.status === 404 ? setPlan(null) : setFailed(true)));
  }, []);

  const days = plan?.calendar?.weeks.flatMap((week) => week.days) ?? [];
  const today = days.find((day) => day.date === todayIso());
  const tasks = today
    ? BLOCKS.flatMap(([block, blockName, icon]) => today.blocks[block].map((task, i) => ({
      id: `${today.day}-${block}-${i}`, block, blockName, icon, ...task })))
    : [];
  const done = tasks.filter((task) => ticks.has(task.id)).length;
  // Short view: the next tasks still to do, in the order of the day.
  const next = [...tasks.filter((t) => !doneAtStart.has(t.id)), ...tasks.filter((t) => doneAtStart.has(t.id))].slice(0, PREVIEW);
  const hiddenToDo = showAll ? 0 : tasks.filter((task) => !next.includes(task) && !ticks.has(task.id)).length;

  function toggle(id) {
    const next = new Set(ticks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicks(next);
    saveTicks(ticksKey(plan), next);
  }

  return (
    <section className="card today" aria-labelledby="today-heading">
      <div className="card-head">
        <h2 id="today-heading">{t("Today's plan")}</h2>
        {today && (
          <div className="today-status">
            <span className="chip">{t("{done} of {total} done", { done, total: tasks.length })}</span>
            <span className="today-progress" aria-hidden="true">
              <span style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
            </span>
          </div>
        )}
      </div>

      {plan === undefined && !failed && <Skeleton cards={0} />}
      {failed && <p className="help">{t("Your plan could not be loaded. Reload the page to try again.")}</p>}
      {plan === null && (
        <div className="today-empty">
          <p>{t("Get a day-by-day plan with meals, exercise and sleep tasks based on your result.")}</p>
          <Link className="btn btn-primary" to="/plan">{t("Create My Plan")}</Link>
        </div>
      )}
      {plan && !today && (
        <div className="today-empty">
          <p>
            {days.length > 0
              ? t("Your plan covers {first} to {last}.", { first: formatDay(days[0].date), last: formatDay(days.at(-1).date) })
              : t("Your saved plan has no calendar days.")}
          </p>
          <Link className="btn btn-light" to="/plan">{t("Open My Plan")}</Link>
        </div>
      )}
      {today && (
        <>
          <TranslationNote {...translation} />
          <ul className="today-tasks">
            {/* Tasks outside the short view stay on the page, folded, so the desktop can open and close them smoothly. */}
            {tasks.map((task) => {
              const type = t(TYPE_NAMES[task.type] ?? task.type);
              const extra = !next.includes(task);
              const folded = extra && !showAll;
              return (
                <li key={task.id} inert={folded} aria-hidden={folded || undefined}
                  className={`time-${task.block}${ticks.has(task.id) ? " done" : ""}${extra ? " extra" : ""}${folded ? " folded" : ""}`}>
                  <label>
                    <input type="checkbox" className="round-tick" checked={ticks.has(task.id)} onChange={() => toggle(task.id)}
                      aria-label={`${type}: ${task.task}`} />
                    <span className="today-icon"><Icon name={task.icon} size={18} /></span>
                    <span className="today-text"><span className="today-task">{task.task}</span><small>{t(task.blockName)} · {type}</small></span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="today-foot">
            {hiddenToDo > 0 && <span className="help">{t("{n} more to do", { n: hiddenToDo })}</span>}
            {tasks.length > PREVIEW && (
              <button type="button" className="today-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                {showAll ? t("Show Fewer") : t("Show All {n}", { n: tasks.length })}
              </button>
            )}
            <Link className="today-link" to="/plan">{t("See Whole Week")}</Link>
          </div>
        </>
      )}
    </section>
  );
}
