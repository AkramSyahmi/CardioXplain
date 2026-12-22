// "Your risk over time" (the monitoring part of CardioXplain): every assessment's risk on Low / Moderate / High bands.
import { useEffect, useRef, useState } from "react";
import { formatDate, formatDateTime } from "../format.js";
import "./RiskTrend.css";

const H = 270, PAD_X = 26, PAD_RIGHT = 92, PAD_TOP = 26, PAD_BOTTOM = 30;
const y = (percent) => PAD_TOP + (1 - percent / 100) * (H - PAD_TOP - PAD_BOTTOM);
const BANDS = [["band-high", 70, 100, "High"], ["band-mod", 40, 70, "Moderate"], ["band-low", 0, 40, "Low"]];

function changeText(first, last) {
  const points = last - first;
  if (points === 0) return "No change since your first assessment";
  return `${points > 0 ? "Up" : "Down"} ${Math.abs(points)} points since your first assessment`;
}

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

export default function RiskTrend({ predictions }) {
  const points = [...predictions].reverse(); // oldest first
  const box = useRef(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState(null); // the point under the mouse or finger

  // The drawing is as wide as its card, so its text is always real 12-13 px instead of shrinking with the chart.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const percents = points.map((p) => p.risk_percent);
  const step = points.length > 1 ? (width - PAD_X - PAD_RIGHT) / (points.length - 1) : 0;
  const x = (i) => (points.length > 1 ? PAD_X + i * step : (width - PAD_RIGHT + PAD_X) / 2);
  const labelled = pickLabels(percents, x);
  const label = `Risk over time: ${points.map((p) => `${p.risk_percent}% on ${formatDate(p.prediction_date)}`).join(", ")}`;
  const first = percents[0];
  const last = percents.at(-1);
  const trend = last > first ? "trend-up" : last < first ? "trend-down" : "";

  // A valley's label goes under its point, where the line does not cross it.
  const isValley = (i) => percents[i] >= 14 && (percents[i - 1] ?? 101) > percents[i] && (percents[i + 1] ?? 101) > percents[i];

  function point(event) {
    const mouseX = event.clientX - box.current.getBoundingClientRect().left;
    const nearest = step ? Math.round((mouseX - PAD_X) / step) : 0;
    setActive(Math.min(points.length - 1, Math.max(0, nearest)));
  }

  const shown = active === null ? null : points[active];

  return (
    <section className="card trend" aria-labelledby="trend-heading">
      <div className="card-head">
        <h2 id="trend-heading">Your risk over time</h2>
        {points.length > 1 && <span className={`chip ${trend}`}>{changeText(first, last)}</span>}
      </div>
      <div className="trend-box" ref={box}>
        <svg viewBox={`0 0 ${width} ${H}`} height={H} role="img" aria-label={label} className="trend-chart"
          onPointerMove={point} onPointerDown={point}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") setActive(null); }}>
          {BANDS.map(([cls, lo, hi, name]) => (
            <g key={cls}>
              <rect className={cls} x={PAD_X - 16} width={width - PAD_X - PAD_RIGHT + 32} y={y(hi)} height={y(lo) - y(hi)} rx="10" />
              {/* Band names sit in their own column right of the chart, so they never touch a point. */}
              <text className="band-label" x={width - PAD_RIGHT + 26} y={(y(hi) + y(lo)) / 2 + 4}>{name}</text>
            </g>
          ))}
          {active !== null && <line className="trend-guide" x1={x(active)} x2={x(active)} y1={y(100)} y2={y(0)} />}
          {points.length > 1 && (
            <polyline className="trend-line" points={points.map((p, i) => `${x(i)},${y(p.risk_percent)}`).join(" ")} />
          )}
          {points.map((p, i) => (
            <circle key={p.prediction_id} className="trend-dot" cx={x(i)} cy={y(p.risk_percent)}
              r={i === active || i === points.length - 1 ? 7 : 4.5} />
          ))}
          {labelled.map((i) => (
            <text key={points[i].prediction_id} className="trend-value" x={x(i)}
              y={y(percents[i]) + (isValley(i) ? 24 : -14)} textAnchor="middle">{percents[i]}%</text>
          ))}
          {points.map((p, i) => (
            // Date labels only for the first and last point, so they never overlap.
            (i === 0 || i === points.length - 1) && (
              <text key={`d${p.prediction_id}`} className="trend-date" x={x(i)} y={H - 6}
                textAnchor={points.length === 1 ? "middle" : i === 0 ? "start" : "end"}>
                {formatDate(p.prediction_date)}
              </text>
            )
          ))}
        </svg>
        {shown && (
          // The chart's own label already lists every value for screen readers.
          <p className="trend-tip" aria-hidden="true"
            style={{ left: Math.min(Math.max(x(active), 84), width - 84), top: y(shown.risk_percent) }}>
            <strong>{shown.risk_percent}% {shown.risk_category}</strong>{formatDateTime(shown.prediction_date)}
          </p>
        )}
      </div>
      {points.length === 1 && <p className="help">Do another assessment later to see your trend.</p>}
      {points.length > labelled.length && <p className="help trend-hint">Point at or tap the chart to see each result.</p>}
    </section>
  );
}
