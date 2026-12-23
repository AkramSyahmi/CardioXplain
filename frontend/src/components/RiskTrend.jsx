// "Your risk over time" (the monitoring part of CardioXplain): every assessment's risk on Low / Moderate / High bands.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatDate, formatDateTime, pointsVersus } from "../format.js";
import "./RiskTrend.css";

const PLOT = 214, PLOT_FIT = 280, PAD_X = 40, AXIS = 40, PAD_RIGHT = 96, PAD_TOP = 26;
const MIN_STEP = 16; // px between points that slanted date labels need; a longer history scrolls sideways
const TICKS = [0, 20, 40, 60, 80, 100];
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

/** The latest result against the first or the highest one. It can never be above the highest, so that is never green. */
function Compare({ percents }) {
  const [base, setBase] = useState("first");
  const difference = percents.at(-1) - (base === "highest" ? Math.max(...percents) : percents[0]);
  return (
    <div className="trend-compare">
      <span className={base === "first" && difference < 0 ? "chip trend-down" : "chip"} role="status">{pointsVersus(difference, base)}</span>
      <div className="trend-toggle" role="group" aria-label="Compare the latest result with">
        {[["first", "First"], ["highest", "Highest"]].map(([key, name]) => (
          <button key={key} type="button" aria-pressed={base === key} onClick={() => setBase(key)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

/** note: one more line under a chart with two or more results.
    fit: a taller chart that always shows the whole history in its card, so it never scrolls sideways (My History). */
export default function RiskTrend({ predictions, note, fit = false }) {
  const plot = fit ? PLOT_FIT : PLOT;
  const y = (percent) => PAD_TOP + (1 - percent / 100) * plot;
  const points = [...predictions].reverse(); // oldest first
  const box = useRef(null);
  const [boxWidth, setBoxWidth] = useState(640);
  const [active, setActive] = useState(null); // the point under the mouse or finger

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

  const width = fit ? boxWidth : Math.max(boxWidth, PAD_X + PAD_RIGHT + (points.length - 1) * MIN_STEP);
  useEffect(() => { box.current.scrollLeft = width; }, [width, boxWidth]); // start at the newest results

  const percents = points.map((p) => p.risk_percent);
  const step = points.length > 1 ? (width - PAD_X - PAD_RIGHT) / (points.length - 1) : 0;
  const x = (i) => (points.length > 1 ? PAD_X + i * step : (width - PAD_RIGHT + PAD_X) / 2);
  const labelled = pickLabels(percents, x);
  const label = `Risk over time: ${points.map((p) => `${p.risk_percent}% on ${formatDate(p.prediction_date)}`).join(", ")}`;

  // Every assessment has its date and time: on two lines when there is room, slanted when there is not.
  const flat = points.length === 1 || step >= 84;
  const height = PAD_TOP + plot + (flat || fit ? 44 : 88);
  // My History and the desktop dashboard swap a crowded row of slanted dates for a few straight ones, counted back from the latest.
  const few = [];
  for (let i = points.length - 1; !flat && i >= 0; i -= 1) if (!few.length || x(few.at(-1)) - x(i) >= 84) few.push(i);
  const years = new Set(points.map((p) => p.prediction_date.slice(0, 4)));
  const dayOf = (iso) => new Date(iso).toLocaleDateString("en-GB",
    { day: "numeric", month: "short", ...(years.size > 1 && { year: "2-digit" }) });
  const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  // A valley's label goes under its point, where the line does not cross it.
  const isValley = (i) => percents[i] >= 14 && (percents[i - 1] ?? 101) > percents[i] && (percents[i + 1] ?? 101) > percents[i];

  function point(event) {
    const mouseX = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const nearest = step ? Math.round((mouseX - PAD_X) / step) : 0;
    setActive(Math.min(points.length - 1, Math.max(0, nearest)));
  }

  const shown = active === null ? null : points[active];

  return (
    <section className="card trend" aria-labelledby="trend-heading">
      <div className="card-head">
        <h2 id="trend-heading">Your risk over time</h2>
        {points.length > 1 && <Compare percents={percents} />}
      </div>
      <div className="trend-frame">
      {/* The % axis stays put while a long history scrolls beside it. */}
      <svg className="trend-yaxis" width={AXIS} height={height} aria-hidden="true">
        {TICKS.map((tick) => (
          <text key={tick} className="trend-axis" x={AXIS - 6} y={y(tick) + 4} textAnchor="end">{tick}%</text>
        ))}
      </svg>
      <div className="trend-box" ref={box}>
        <div className="trend-plot" style={{ width }}>
          <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={label} className="trend-chart"
            onPointerMove={point} onPointerDown={point}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") setActive(null); }}>
            {BANDS.map(([cls, lo, hi, name, range]) => (
              <g key={cls}>
                <rect className={cls} x={PAD_X - 40} width={width - PAD_X - PAD_RIGHT + 58} y={y(hi)} height={y(lo) - y(hi)} />
                {/* Band names sit in their own column right of the chart, so they never touch a point. */}
                <text className="band-label" x={width - PAD_RIGHT + 28} y={(y(hi) + y(lo)) / 2 - 3}>{name}</text>
                <text className="trend-axis" x={width - PAD_RIGHT + 28} y={(y(hi) + y(lo)) / 2 + 13}>{range}</text>
              </g>
            ))}
            {TICKS.map((tick) => (
              <line key={tick} className="trend-grid" x1={PAD_X - 40} x2={width - PAD_RIGHT + 18} y1={y(tick)} y2={y(tick)} />
            ))}
            {active !== null && <line className="trend-guide" x1={x(active)} x2={x(active)} y1={y(100)} y2={y(0)} />}
            {points.length > 1 && (
              <polyline className="trend-line" points={points.map((p, i) => `${x(i)},${y(p.risk_percent)}`).join(" ")} />
            )}
            {points.map((p, i) => (!fit || step >= DOT_STEP || i === active || labelled.includes(i)) && (
              <circle key={p.prediction_id} className="trend-dot" cx={x(i)} cy={y(p.risk_percent)}
                r={i === active || i === points.length - 1 ? 7 : 4.5} />
            ))}
            {labelled.map((i) => (
              <text key={points[i].prediction_id} className="trend-value" x={x(i)}
                y={y(percents[i]) + (isValley(i) ? 24 : -14)} textAnchor="middle">{percents[i]}%</text>
            ))}
            {points.map((p, i) => (flat ? (
              <text key={p.prediction_id} className="trend-axis" x={x(i)} y={y(0) + 20} textAnchor="middle">
                {dayOf(p.prediction_date)}<tspan x={x(i)} dy="15">{timeOf(p.prediction_date)}</tspan>
              </text>
            ) : !fit && (
              <text key={p.prediction_id} className="trend-axis trend-slanted" textAnchor="end"
                transform={`translate(${x(i) + 4} ${y(0) + 14}) rotate(-60)`}>
                {dayOf(p.prediction_date)}, {timeOf(p.prediction_date)}
              </text>
            )))}
            {few.map((i) => (
              <text key={points[i].prediction_id} className={fit ? "trend-axis" : "trend-axis trend-few"} x={x(i)} y={y(0) + 20} textAnchor="middle">
                {dayOf(points[i].prediction_date)}<tspan x={x(i)} dy="15">{timeOf(points[i].prediction_date)}</tspan>
              </text>
            ))}
          </svg>
          {shown && (
            // The chart's own label already lists every value for screen readers.
            <p className={y(shown.risk_percent) < 90 ? "trend-tip trend-tip-below" : "trend-tip"} aria-hidden="true"
              style={{ left: Math.min(Math.max(x(active), 84), width - 84), top: y(shown.risk_percent) }}>
              <strong>{shown.risk_percent}% {shown.risk_category}</strong>{formatDateTime(shown.prediction_date)}
            </p>
          )}
        </div>
      </div>
      </div>
      {points.length === 1 && <p className="help">Do another assessment later to see your trend.</p>}
      {points.length > 1 && (
        <p className="help trend-hint">
          Results are in date order with equal gaps, however far apart the dates are.
          {points.length > labelled.length && " Point at or tap the chart to see each one."}
          {width > boxWidth && " Scroll it sideways for older ones."}
        </p>
      )}
      {points.length > 1 && note && <p className="help trend-hint">{note}</p>}
    </section>
  );
}
