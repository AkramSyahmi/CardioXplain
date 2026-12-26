// Day-by-day calendar health action plan (UC-1000, CHANGES.md #25). Ticks are kept in this browser.
import { useState } from "react";
import { t } from "../i18n.jsx";
import { formatDay } from "../format.js";

function isoDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export const todayIso = () => isoDate(new Date());
import useCounted from "../useCounted.js";
import useMedia from "../useMedia.js";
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

/** False = this browser has no record for the plan, so nobody can say how much was done. An empty record means 0 done. */
export function hasTicks(key) {
  try {
    return Array.isArray(JSON.parse(localStorage.getItem(key)));
  } catch {
    return false;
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

/**
 * Where a plan stands today, whatever number of assessments there are:
 * "active" (has tasks today), "waiting" (a 30-day plan is still running, but its next week is not generated yet),
 * "upcoming" (starts later), "ended" (its scheduled days are over, ticked or not) or "text" (an old plan without days).
 * finished: every task of the whole plan is ticked in this browser.
 */
export function planStatus(plan) {
  const days = plan.calendar?.weeks.flatMap((week) => week.days) ?? [];
  if (!days.length) return { state: "text" };
  const today = todayIso();
  const written = days.at(-1);
  const [year, month, date] = written.date.split("-").map(Number);
  const last = isoDate(new Date(year, month - 1, date + plan.calendar.length - written.day)); // also counts weeks still to come
  const state = last < today ? "ended" : days.some((day) => day.date === today) ? "active" : written.date < today ? "waiting" : "upcoming";
  const ticks = loadTicks(ticksKey(plan));
  const ids = days.flatMap(taskIds);
  const done = ids.filter((id) => ticks.has(id)).length;
  return { state, first: days[0].date, last, week: plan.calendar.weeks.length, done, total: ids.length,
    finished: done === ids.length && days.length === plan.calendar.length };
}

// Steps with a safety reminder ("stop if you feel dizzy", "ask your doctor") start open, never folded away.
// Newer plans keep warnings in task.caution, which is always in view; this stays for older plans and as a second check.
const SAFETY = /dizz|breathless|chest|unwell|doctor|healthcare|pening|pusing|sesak|dada(?! ayam)|tidak sihat|doktor|profesional kesihatan|klinik/i;

/** Desktop: a circle that fills as tasks are ticked. The words beside it say the same, so it is hidden from screen readers. */
function Ring({ done, total, children }) {
  const part = total ? done / total : 0;
  return (
    <span className={part === 1 ? "ring is-full" : "ring"} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle className="ring-track" cx="50" cy="50" r="44" />
        <circle className="ring-fill" cx="50" cy="50" r="44" pathLength="100" style={{ strokeDashoffset: 100 - part * 100, opacity: part ? 1 : 0 }} />
      </svg>
      {children}
    </span>
  );
}

function WeekRing({ done, total }) {
  const percent = useCounted(Math.round((done / total) * 100));
  return <Ring done={done} total={total}><b>{percent}<small>%</small></b></Ring>;
}

const taskCount = (n) => (n === 1 ? t("1 task") : t("{n} tasks", { n }));

function encouragement(done, total) {
  if (done === total) return t("Everything is done. Well done!");
  if (done === 0) return t("Start with one small task.");
  return total - done === 1 ? t("Just one task left.") : t("Good progress, {n} tasks left.", { n: total - done });
}

/** "21 Dec to 27 Dec 2026"; both years when the week crosses New Year. */
function dateRange(days) {
  const [first, last] = [days[0], days.at(-1)].map((day) => formatDay(day.date).split(" ").slice(1));
  return t("{first} to {last}", { first: (first[2] === last[2] ? first.slice(0, 2) : first).join(" "), last: last.join(" ") });
}

/** Desktop: the next week of a 30-day plan, before it exists. It is laid out like a real week, which later takes its place. */
export function NextWeek({ ref, calendar, week, working, children }) {
  const last = calendar.weeks.at(-1).days.at(-1);
  const [year, month, date] = last.date.split("-").map(Number);
  const days = [1, Math.min(7, calendar.length - last.day)].map((n) => ({ date: isoDate(new Date(year, month - 1, date + n)) }));
  return (
    <section className={working ? "card week-next is-working" : "card week-next"} aria-label={t("Week {week}, not generated yet", { week })} ref={ref}>
      <div className="plan-week-head">
        <span className="ring" aria-hidden="true">
          <svg viewBox="0 0 100 100"><circle className="ring-track" cx="50" cy="50" r="44" pathLength="100" /></svg>
          <Icon name="calendar" size={28} />
        </span>
        <p className="week-dates">{dateRange(days)}</p>
        <h2>{t("Week {week}", { week })}</h2>
        <span className="help">{working ? t("This can take up to 45 seconds") : t("Not generated yet")}</span>
        {children[0]}
      </div>
      {children[1]}
    </section>
  );
}

/** Desktop: the part of a week that folds away. It stays in the page, so ticks, the open day and open steps are kept. */
function Fold({ id, children }) {
  return <div className="week-fold" id={id}><div>{children}</div></div>;
}

/**
 * fresh: desktop, the week that was just generated: { week, kind }. A new plan rises into place; a next week fills its placeholder.
 * readOnly: a previous plan. Its ticks are shown but locked. Without a record in this browser there are no ticks and no
 * counts at all, because an empty box would say "not done".
 */
export default function PlanCalendar({ plan, fresh, readOnly = false }) {
  const storageKey = ticksKey(plan);
  const [known] = useState(() => !readOnly || hasTicks(storageKey));
  const [ticks, setTicks] = useState(() => loadTicks(storageKey));
  // One day shown at a time (today, or day 1 if the plan has not started); the day buttons pick it.
  const allDays = plan.calendar.weeks.flatMap((week) => week.days);
  const today = readOnly ? "" : todayIso(); // a previous plan has no "today": it opens on its first day
  const [saved, setSaved] = useState(true);
  const countDone = (ids) => ids.filter((id) => ticks.has(id)).length;
  const desktop = useMedia("(min-width: 1101px)");
  // Desktop: every week folds on its own and keeps its own open day. At first only the current week is open.
  const { weeks } = plan.calendar;
  // Chosen once, so a week that arrives later never folds the one being read.
  const [startWeek] = useState(() => (weeks.findLast((week) => week.days[0].date <= today) ?? weeks[0])?.week);
  const [folds, setFolds] = useState({}); // { week number: open? }, only for weeks the user has clicked
  const [picked, setPicked] = useState({}); // { week number: { day, from: the side it comes in from } }
  const isOpen = (week) => folds[week.week] ?? (week.week === startWeek || week.days.some((day) => day.date === today));
  const dayOf = (week) => (desktop
    ? picked[week.week]?.day ?? (week.days.find((day) => day.date === today) ?? week.days[0]).day
    : openDay);
  const [openDay, setOpenDay] = useState(() => (allDays.find((day) => day.date === today) ?? allDays[0])?.day);

  function toggle(id) {
    const next = new Set(ticks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicks(next);
    setSaved(saveTicks(storageKey, next));
  }

  function show(week, day) {
    if (day === dayOf(week)) return;
    setOpenDay(day);
    setPicked({ ...picked, [week.week]: { day, from: day > dayOf(week) ? "later" : "earlier" } });
  }

  return (
    <>
      {!saved && <p role="alert">{t("Your browser is blocking storage, so your ticks will be lost when you leave this page.")}</p>}
      {weeks.map((week) => {
        const open = isOpen(week);
        const shown = dayOf(week);
        const weekIds = week.days.flatMap(taskIds);
        const place = week.days.findIndex((day) => day.day === shown);
        const head = (
          <div className="plan-week-head">
            {desktop && known && <WeekRing done={countDone(weekIds)} total={weekIds.length} />}
            {desktop && !known && <span className="ring ring-unknown" aria-hidden="true"><Icon name="calendar" size={28} /></span>}
            {desktop && <p className="week-dates">{dateRange(week.days)}{week.days.some((day) => day.date === today) && ` (${t("this week")})`}</p>}
            {desktop ? (
              <h2 tabIndex={-1}>
                <button type="button" className="week-toggle" aria-expanded={open} aria-controls={`week-${week.week}-days week-${week.week}-tasks`}
                  onClick={() => setFolds({ ...folds, [week.week]: !open })}>
                  {t("Week {week}", { week: week.week })}: {week.theme}
                </button>
              </h2>
            ) : <h2>{t("Week {week}", { week: week.week })}: {week.theme}</h2>}
            <span className="help">{known ? t("Whole week: {done} of {total} tasks done", { done: countDone(weekIds), total: weekIds.length }) : taskCount(weekIds.length)}</span>
            {desktop && <span className="week-chevron" aria-hidden="true" />}
          </div>
        );
        const dayBar = (
          <nav className="day-bar" aria-label={t("Days in week {week}", { week: week.week })}>
            {desktop && place >= 0 && <span className="day-marker" style={{ "--place": place }} aria-hidden="true" />}
            {week.days.map((day) => {
              const [weekday, date] = formatDay(day.date).split(" ");
              const ids = taskIds(day);
              const states = [day.date === today && t("Today"), countDone(ids) === ids.length && t("All done")].filter(Boolean);
              return (
                <button key={day.day} type="button" aria-pressed={shown === day.day}
                  className={`day-pill${countDone(ids) === ids.length ? " is-done" : ""}${day.date === today ? " is-today" : ""}`}
                  aria-label={[`${weekday} ${date}`, ...states].join(", ")} onClick={() => show(week, day.day)}>
                  {weekday}
                  {!desktop ? <b>{date}</b> : known ? <Ring done={countDone(ids)} total={ids.length}><b>{date}</b></Ring> : <span className="ring"><b>{date}</b></span>}
                  {/* An empty line keeps every button the same height. */}
                  <small>{states.join(", ") || "\u00a0"}</small>
                </button>
              );
            })}
          </nav>
        );
        const openDays = week.days.filter((day) => day.day === shown).map((day) => {
          const ids = taskIds(day);
          const done = countDone(ids);
          return (
            <section key={day.day} id={`day-${day.day}`} className="plan-day" data-from={(desktop && picked[week.week]?.from) || undefined}
              aria-label={`${formatDay(day.date)}, ${t("Day {day}", { day: day.day })}: ${day.title}`}>
              <div className="plan-day-head">
                <div>
                  <p className="plan-day-date">{formatDay(day.date)}{day.date === today && ` (${t("today")})`}</p>
                  <h3>{t("Day {day}", { day: day.day })}: {day.title}</h3>
                </div>
                <div className="today-status">
                  <span className={desktop ? "day-count" : "chip"} role="status">{known ? t("{done} of {total} tasks done", { done, total: ids.length }) : taskCount(ids.length)}</span>
                  {desktop && !readOnly && <span className="day-cheer" key={encouragement(done, ids.length)}>{encouragement(done, ids.length)}</span>}
                  {known && <span className="today-progress" aria-hidden="true">
                    <span style={{ width: `${(done / ids.length) * 100}%` }} />
                  </span>}
                </div>
              </div>
              {BLOCKS.map(([block, blockName, icon]) => {
                const left = day.blocks[block].filter((_, i) => !ticks.has(`${day.day}-${block}-${i}`)).length;
                return (
                <div key={block} className={`slot time-${block}${desktop ? " card" : ""}`}>
                  <span className="slot-icon"><Icon name={icon} /></span>
                  <h4>{t(blockName)}</h4>
                  {desktop && !known && <p className="slot-count">{taskCount(day.blocks[block].length)}</p>}
                  {desktop && known && <p className={left ? "slot-count" : "slot-count is-done"}>{left ? t("{done} of {total} done", { done: day.blocks[block].length - left, total: day.blocks[block].length }) : t("All done")}</p>}
                  <ul className="tasks">
                    {day.blocks[block].map((task, i) => {
                      const id = `${day.day}-${block}-${i}`;
                      const type = t(TYPE_NAMES[task.type] ?? task.type);
                      const words = (
                        <span className="task-text">
                          <span className="tag" aria-hidden="true">{type}</span>
                          {task.task}
                        </span>
                      );
                      return (
                        <li key={id} className={ticks.has(id) ? "task done" : "task"}>
                          {known ? (
                            <label>
                              <input type="checkbox" className="round-tick" checked={ticks.has(id)} disabled={readOnly} onChange={() => toggle(id)}
                                aria-label={`${type}: ${task.task}`} aria-describedby={task.caution && `caution-${id}`} />
                              {words}
                            </label>
                          ) : <div className="task-plain">{words}</div>}
                          {task.caution && <p className="task-caution" id={`caution-${id}`}><Icon name="alert" size={18} />{task.caution}</p>}
                          {/* Folded (except safety reminders), so the day reads as a short checklist; the details are one click away. */}
                          {task.steps?.length > 0 && (
                            <details className="steps" open={task.steps.some((step) => SAFETY.test(step))}>
                              <summary>{t("How to do it")}<span className="visually-hidden">: {task.task}</span></summary>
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
                );
              })}
            </section>
          );
        });
        return desktop ? (
          <section key={week.week} className={open ? "plan-week is-open" : "plan-week"}>
            <div className={fresh?.week === week.week ? `card week-card is-${fresh.kind}` : "card week-card"}>
              {head}
              <Fold id={`week-${week.week}-days`}>{dayBar}</Fold>
            </div>
            <Fold id={`week-${week.week}-tasks`}>{openDays}</Fold>
          </section>
        ) : (
          <section key={week.week} className="card plan-week">
            {head}
            {dayBar}
            {openDays}
          </section>
        );
      })}
    </>
  );
}
