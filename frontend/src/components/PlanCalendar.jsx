// Day-by-day calendar health action plan (UC-1000, CHANGES.md #25). Ticks are kept in this browser.
import { useState } from "react";
import { formatDay } from "../format.js";

function todayIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
import Icon from "./Icon.jsx";
import "./PlanCalendar.css";

export const BLOCKS = [["morning", "Morning", "sun"], ["afternoon", "Afternoon", "cloud"], ["evening", "Evening", "moon"]];
export const TYPE_NAMES = { meal: "Meal", workout: "Workout", hydration: "Hydration", sleep: "Sleep", habit: "Habit" };

/** Ticks are saved per plan in this browser; the dashboard's Today's plan uses the same key. */
export function ticksKey(plan) {
  return `cardioxplain_plan_${plan.prediction_id}_${plan.generated_at}`;
}

export function loadTicks(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {
    return new Set();
  }
}

/** Returns false when the browser blocks storage (e.g. private mode), so the ticks will not be remembered. */
export function saveTicks(key, ticks) {
  try {
    localStorage.setItem(key, JSON.stringify([...ticks]));
    return true;
  } catch {
    return false;
  }
}

const taskIds = (day) => BLOCKS.flatMap(([block]) => day.blocks[block].map((_, i) => `${day.day}-${block}-${i}`));

// Steps with a safety reminder ("stop if you feel dizzy", "ask your doctor") start open, never folded away.
const SAFETY = /dizz|breathless|chest|unwell|doctor|healthcare/i;

export default function PlanCalendar({ plan }) {
  const storageKey = ticksKey(plan);
  const [ticks, setTicks] = useState(() => loadTicks(storageKey));
  // One day shown at a time (today, or day 1 if the plan has not started); the day buttons pick it.
  const allDays = plan.calendar.weeks.flatMap((week) => week.days);
  const today = todayIso();
  const [saved, setSaved] = useState(true);
  const countDone = (ids) => ids.filter((id) => ticks.has(id)).length;
  const [openDay, setOpenDay] = useState(() => (allDays.find((day) => day.date === today) ?? allDays[0])?.day);

  function toggle(id) {
    const next = new Set(ticks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicks(next);
    setSaved(saveTicks(storageKey, next));
  }

  return (
    <>
      {allDays.at(-1)?.date < today && (
        <p className="plan-past">
          The days in this plan have passed (last day: {formatDay(allDays.at(-1).date)}). You can still read and tick them.
        </p>
      )}
      {!saved && <p role="alert">Your browser is blocking storage, so your ticks will be lost when you leave this page.</p>}
      {plan.calendar.weeks.map((week) => {
        const weekIds = week.days.flatMap(taskIds);
        return (
        <section key={week.week} className="card plan-week">
          <div className="plan-week-head">
            <h2>Week {week.week}: {week.theme}</h2>
            <span className="help">Whole week: {countDone(weekIds)} of {weekIds.length} tasks done</span>
          </div>
          <nav className="day-bar" aria-label={`Days in week ${week.week}`}>
            {week.days.map((day) => {
              const [weekday, date] = formatDay(day.date).split(" ");
              const ids = taskIds(day);
              const states = [day.date === today && "Today", countDone(ids) === ids.length && "All done"].filter(Boolean);
              return (
                <button key={day.day} type="button" className="day-pill" aria-pressed={openDay === day.day}
                  aria-label={[`${weekday} ${date}`, ...states].join(", ")} onClick={() => setOpenDay(day.day)}>
                  {weekday}<b>{date}</b>
                  {/* An empty line keeps every button the same height. */}
                  <small>{states.join(", ") || "\u00a0"}</small>
                </button>
              );
            })}
          </nav>
          {week.days.filter((day) => day.day === openDay).map((day) => {
            const ids = taskIds(day);
            const done = countDone(ids);
            return (
              <section key={day.day} id={`day-${day.day}`} className="plan-day"
                aria-label={`${formatDay(day.date)}, Day ${day.day}: ${day.title}`}>
                <div className="plan-day-head">
                  <div>
                    <p className="plan-day-date">{formatDay(day.date)}{day.date === today && " (today)"}</p>
                    <h3>Day {day.day}: {day.title}</h3>
                  </div>
                  <div className="today-status">
                    <span className="chip" role="status">{done} of {ids.length} tasks done</span>
                    <span className="today-progress" aria-hidden="true">
                      <span style={{ width: `${(done / ids.length) * 100}%` }} />
                    </span>
                  </div>
                </div>
                {BLOCKS.map(([block, blockName, icon]) => (
                  <div key={block} className={`slot time-${block}`}>
                    <span className="slot-icon"><Icon name={icon} /></span>
                    <h4>{blockName}</h4>
                    <ul className="tasks">
                      {day.blocks[block].map((task, i) => {
                        const id = `${day.day}-${block}-${i}`;
                        const type = TYPE_NAMES[task.type] ?? task.type;
                        return (
                          <li key={id} className={ticks.has(id) ? "task done" : "task"}>
                            <label>
                              <input type="checkbox" checked={ticks.has(id)} onChange={() => toggle(id)}
                                aria-label={`${type}: ${task.task}`} />
                              <span className="task-text">
                                <span className="tag" aria-hidden="true">{type}</span>
                                {task.task}
                              </span>
                            </label>
                            {/* Folded (except safety reminders), so the day reads as a short checklist; the details are one click away. */}
                            {task.steps.length > 0 && (
                              <details className="steps" open={task.steps.some((step) => SAFETY.test(step))}>
                                <summary>How to do it<span className="visually-hidden">: {task.task}</span></summary>
                                <ol>
                                  {task.steps.map((step, s) => <li key={s}>{step}</li>)}
                                </ol>
                              </details>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </section>
            );
          })}
        </section>
        );
      })}
    </>
  );
}
