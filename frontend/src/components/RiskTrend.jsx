// "Your risk over time" (the monitoring part of CardioXplain): every assessment's risk on Low / Moderate / High bands.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { locale, t } from "../i18n.jsx";
import { formatDate, formatDateTime, pointsVersus } from "../format.js";
import useMedia from "../useMedia.js";
import "./RiskTrend.css";

const PLOT = 214, PLOT_TALL = 280, PAD_X = 40, AXIS = 40, PAD_RIGHT = 96, PAD_TOP = 26;
const MIN_STEP = 16; // px between points that slanted date labels need; a longer history scrolls sideways
const TICKS = [0, 20, 40, 60, 80, 100];
const LEGEND = [["low", "Low", "0–39%"], ["mod", "Moderate", "40–69%"], ["high", "High", "70%+"]];
const THRESHOLDS = [["mod", 40], ["high", 70]]; // where Moderate and High start
const BANDS = [["band-high", 70, 100, "High", "70%+"], ["band-mod", 40, 70, "Moderate", "40–69%"], ["band-low", 0, 40, "Low", "0–39%"]];
const DOT_STEP = 12; // px between points below which the dots would run together, so only the key ones are drawn

/** Which points get a printed %: latest, first, highest and lowest, then any others that fit without touching. */
export function pickLabels(percents, x) {
  const last = percents.length - 1;
  const picked = [last];
  const fits = (i) => i >= 0 && picked.every((j) => Math.abs(x(i) - x(j)) >= 40);
  const add = (i) => { if (fits(i)) picked.push(i); };
  add(0);
  for (const extreme of [Math.max(...percents), Math.min(...percents)]) {
    // The same high or low can repeat: label the newest one that has room, once.
    if (!picked.some((i) => percents[i] === extreme)) add(percents.findLastIndex((p, i) => p === extreme && fits(i)));
  }
  // A crowded chart keeps only the key points; a short one labels everything that fits.
  if (percents.length <= 8) percents.forEach((_, i) => add(i));
  return picked;
}

/** A smooth line through equally spaced points: [[x, y], ...] -> an SVG path. Between two points the curve stays between
    their two values (monotone cubic), so it never shows a higher or lower risk than was measured. */
export function smoothPath(points) {
  const gap = points.length > 1 ? points[1][0] - points[0][0] : 0;
  const rise = points.slice(1).map(([, y], i) => y - points[i][1]);
  const lean = points.map((_, i) => { // how much the curve climbs or falls at each point, per gap
    const [a, b] = [rise[i - 1] ?? rise[i], rise[i] ?? rise[i - 1]];
    return a * b > 0 ? (2 * a * b) / (a + b) : 0; // flat at every peak, valley and level stretch
  });
  return points.map(([x, y], i) => (i === 0 ? `M${x},${y}`
    : `C${x - gap * 2 / 3},${points[i - 1][1] + lean[i - 1] / 3} ${x - gap / 3},${y - lean[i] / 3} ${x},${y}`)).join("");
}

/** The latest result against the first or the highest one. It can never be above the highest, so that is never green. */
function Compare({ percents }) {
  const [base, setBase] = useState("first");
  const difference = percents.at(-1) - (base === "highest" ? Math.max(...percents) : percents[0]);
  return (
    <div className="trend-compare">
      <span className={base === "first" && difference < 0 ? "chip trend-down" : "chip"} role="status"><span key={base} className="trend-versus">{pointsVersus(difference, base)}</span></span>
      <div className="trend-toggle" role="group" aria-label={t("Compare the latest result with")}>
        {[["first", "First"], ["highest", "Highest"]].map(([key, name]) => (
          <button key={key} type="button" aria-pressed={base === key} onClick={() => setBase(key)}>{t(name)}</button>
        ))}
      </div>
    </div>
  );
}

/** The chart in one sentence, for people who do not read charts. */
export function trendSentence(percents) {
  const [first, latest] = [percents[0], percents.at(-1)];
  const values = { latest, n: Math.abs(latest - first) };
  if (latest === first) return t("Your latest estimate is {latest}%, the same as your first.", values);
  if (values.n === 1) return latest < first ? t("Your latest estimate is {latest}%. That is {n} percentage point lower than your first.", values)
    : t("Your latest estimate is {latest}%. That is {n} percentage point higher than your first.", values);
  return latest < first ? t("Your latest estimate is {latest}%. That is {n} percentage points lower than your first.", values)
    : t("Your latest estimate is {latest}%. That is {n} percentage points higher than your first.", values);
}

/** note: one more line under a chart with two or more results.
    tall: more height, for a chart as wide as the page (My History).
    Desktop draws a smooth line, threshold lines and a legend, and the whole history always fits its card.
    Phones and tablets keep straight lines and scroll sideways. */
export default function RiskTrend({ predictions, note, tall = false }) {
  const desktop = useMedia("(min-width: 1101px)");
  const padRight = desktop ? 60 : PAD_RIGHT;
  const plot = tall ? PLOT_TALL : PLOT;
  const y = (percent) => PAD_TOP + (1 - percent / 100) * plot;
  const points = [...predictions].reverse(); // oldest first
  const box = useRef(null);
  const [boxWidth, setBoxWidth] = useState(640);
  // The point under the mouse or finger. visit counts the times the mouse came in, so the tooltip opens in place
  // and only glides while the mouse stays on the chart.
  const [hover, setHover] = useState({ index: 0, on: false, visit: 0 });
  const active = hover.on ? hover.index : null;

  // The drawing is as wide as its card, so its text is always real 12-13 px instead of shrinking with the chart.
  // Measured once before the first paint, so it does not start narrow and jump.
  useLayoutEffect(() => {
    if (box.current.clientWidth) setBoxWidth(box.current.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setBoxWidth(next);
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const width = desktop ? boxWidth : Math.max(boxWidth, PAD_X + padRight + (points.length - 1) * MIN_STEP);
  useEffect(() => { box.current.scrollLeft = width; }, [width, boxWidth]); // start at the newest results

  const fillId = useId();
  const percents = points.map((p) => p.risk_percent);
  const step = points.length > 1 ? (width - PAD_X - padRight) / (points.length - 1) : 0;
  const x = (i) => (points.length > 1 ? PAD_X + i * step : (width - padRight + PAD_X) / 2);
  const labelled = pickLabels(percents, x);
  const label = `${t("Risk over time")}: ${points.map((p) => t("{percent}% on {date}", { percent: p.risk_percent, date: formatDate(p.prediction_date) })).join(", ")}`;

  // Every assessment has its date and time: on two lines when there is room, slanted when there is not.
  // Desktop swaps a crowded row of slanted dates for a few straight ones, counted back from the latest.
  const flat = points.length === 1 || step >= 84;
  const height = PAD_TOP + plot + (desktop ? 40 : flat ? 44 : 88);
  const few = [];
  for (let i = points.length - 1; desktop && !flat && i >= 0; i -= 1) if (!few.length || x(few.at(-1)) - x(i) >= 84) few.push(i);
  const years = new Set(points.map((p) => p.prediction_date.slice(0, 4)));
  const dayOf = (iso) => new Date(iso).toLocaleDateString(locale(),
    { day: "numeric", month: "short", ...(years.size > 1 && { year: "2-digit" }) });
  const timeOf = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  // A valley's label goes under its point, where the line does not cross it.
  // On desktop points can be 3 px apart, so everything as near as the label is wide counts, not only the next point.
  const isValley = (i) => {
    if (percents[i] < (desktop ? 2000 / plot : 14)) return false; // no room above the dates
    if (!desktop) return (percents[i - 1] ?? 101) > percents[i] && (percents[i + 1] ?? 101) > percents[i];
    const reach = Math.max(1, Math.floor(20 / (step || 20)));
    const near = percents.slice(Math.max(0, i - reach), i + reach + 1);
    return near.every((p) => p >= percents[i]) && (near.length === 1 || near.some((p) => p > percents[i]));
  };

  const clear = (i) => (desktop && i === points.length - 1 ? 5 : 0); // the latest number stays clear of its halo

  function point(event) {
    const mouseX = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const nearest = step ? Math.round((mouseX - PAD_X) / step) : 0;
    const index = Math.min(points.length - 1, Math.max(0, nearest));
    setHover((was) => (was.on && was.index === index ? was : { index, on: true, visit: was.visit + (was.on ? 0 : 1) }));
  }

  // Desktop keeps the tooltip after the mouse leaves, so it can fade out.
  const line = desktop && points.length > 1 ? smoothPath(points.map((p, i) => [x(i), y(p.risk_percent)])) : "";
  const shown = hover.on || (desktop && hover.visit > 0) ? points[Math.min(hover.index, points.length - 1)] : null;
  const tipClass = ["trend-tip", shown && y(shown.risk_percent) < 90 && "trend-tip-below", !hover.on && "trend-tip-off"].filter(Boolean).join(" ");

  return (
    <section className="card trend" aria-labelledby="trend-heading">
      <div className="card-head">
        <h2 id="trend-heading">{t("Your risk over time")}</h2>
        {points.length > 1 && <Compare percents={percents} />}
      </div>
      {points.length > 1 && <p className="trend-sentence">{trendSentence(percents)}</p>}
      {desktop && (
        <ul className="trend-legend" aria-label={t("Risk categories")}>
          {LEGEND.map(([key, name, range]) => <li key={key}><i className={`legend-${key}`} />{t(name)} <span>{range}</span></li>)}
        </ul>
      )}
      <div className="trend-frame">
      {/* The % axis stays put while a long history scrolls beside it. */}
      <svg className="trend-yaxis" width={AXIS} height={height} aria-hidden="true">
        {TICKS.map((tick) => (
          <text key={tick} className="trend-axis" x={AXIS - 6} y={y(tick) + 4} textAnchor="end">{tick}{(!desktop || tick === 100) && "%"}</text>
        ))}
      </svg>
      <div className="trend-box" ref={box}>
        <div className="trend-plot" style={{ width }}>
          <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={label} className="trend-chart"
            onPointerMove={point} onPointerDown={point}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") setHover((was) => ({ ...was, on: false })); }}>
            {BANDS.map(([cls, lo, hi, name, range]) => (
              <g key={cls}>
                <rect className={cls} x={PAD_X - 40} width={width - PAD_X - padRight + 58} y={y(hi)} height={y(lo) - y(hi)} />
                {/* Band names sit in their own column right of the chart, so they never touch a point. Desktop has the legend. */}
                {!desktop && <><text className="band-label" x={width - padRight + 28} y={(y(hi) + y(lo)) / 2 - 3}>{t(name)}</text>
                <text className="trend-axis" x={width - padRight + 28} y={(y(hi) + y(lo)) / 2 + 13}>{range}</text></>}
              </g>
            ))}
            {TICKS.map((tick) => (
              <line key={tick} className="trend-grid" x1={PAD_X - 40} x2={width - padRight + 18} y1={y(tick)} y2={y(tick)} />
            ))}
            {desktop && THRESHOLDS.map(([key, percent]) => (
              <g key={key} className={`trend-threshold threshold-${key}`}>
                <line x1={0} x2={width - padRight + 18} y1={y(percent)} y2={y(percent)} />
                <text className="trend-axis" x={width - padRight + 26} y={y(percent) + 4}>{percent}%</text>
              </g>
            ))}
            {active !== null && (
              <line className="trend-guide" x1={0} x2={0} y1={y(100)} y2={y(0)} style={{ transform: `translateX(${x(active)}px)` }} />
            )}
            {line && (
              <>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop className="trend-fill-top" offset="0" /><stop className="trend-fill-end" offset="1" />
                </linearGradient>
                <path className="trend-fill" fill={`url(#${fillId})`} d={`${line}V${y(0)}H${x(0)}Z`} />
                <path className="trend-line" pathLength="1" d={line} />
              </>
            )}
            {desktop && <circle className="trend-halo" cx={x(points.length - 1)} cy={y(percents.at(-1))} r={15} />}
            {!desktop && points.length > 1 && (
              <polyline className="trend-line" points={points.map((p, i) => `${x(i)},${y(p.risk_percent)}`).join(" ")} />
            )}
            <g className="trend-marks">
            {points.map((p, i) => (!desktop || step >= DOT_STEP || i === active || labelled.includes(i)) && (
              <circle key={p.prediction_id} className={i === active || i === points.length - 1 ? "trend-dot trend-dot-main" : "trend-dot"} cx={x(i)} cy={y(p.risk_percent)}
                r={i === active || i === points.length - 1 ? 7 : 4.5} />
            ))}
            {labelled.map((i) => (
              <text key={points[i].prediction_id} className={i === points.length - 1 ? "trend-value trend-value-latest" : "trend-value"} x={x(i)}
                y={y(percents[i]) + (isValley(i) ? 24 + clear(i) : -14 - clear(i))} textAnchor="middle">{percents[i]}%</text>
            ))}
            </g>
            {points.map((p, i) => (flat ? (
              <text key={p.prediction_id} className="trend-axis" x={x(i)} y={y(0) + 20} textAnchor="middle">
                {dayOf(p.prediction_date)}<tspan x={x(i)} dy="15">{timeOf(p.prediction_date)}</tspan>
              </text>
            ) : !desktop && (
              <text key={p.prediction_id} className="trend-axis trend-slanted" textAnchor="end"
                transform={`translate(${x(i) + 4} ${y(0) + 14}) rotate(-60)`}>
                {dayOf(p.prediction_date)}, {timeOf(p.prediction_date)}
              </text>
            )))}
            {few.map((i) => (
              <text key={points[i].prediction_id} className="trend-axis trend-few" x={x(i)} y={y(0) + 20} textAnchor="middle">
                {dayOf(points[i].prediction_date)}<tspan x={x(i)} dy="15">{timeOf(points[i].prediction_date)}</tspan>
              </text>
            ))}
          </svg>
          {shown && (
            // The chart's own label already lists every value for screen readers.
            <p key={hover.visit} className={tipClass} aria-hidden="true"
              style={{ left: Math.min(Math.max(x(points.indexOf(shown)), 84), width - 84), top: y(shown.risk_percent) }}>
              <strong>{desktop && <i className={`legend-${LEGEND.find(([, name]) => name === shown.risk_category)?.[0]}`} />}{shown.risk_percent}% {t(shown.risk_category)}</strong>{formatDateTime(shown.prediction_date)}
            </p>
          )}
        </div>
      </div>
      </div>
      {points.length === 1 && <p className="help">{t("Do another assessment later to see your trend.")}</p>}
      {points.length > 1 && (
        <p className="help trend-hint">
          {t("Results are in date order with equal gaps, however far apart the dates are.")}
          {points.length > labelled.length && ` ${t("Point at or tap the chart to see each one.")}`}
          {width > boxWidth && ` ${t("Scroll it sideways for older ones.")}`}
        </p>
      )}
      {points.length > 1 && note && <p className="help trend-hint">{note}</p>}
    </section>
  );
}
