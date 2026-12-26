// Half-circle tick gauge for the risk score. The category always comes from the backend and is shown in words.
import { useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n.jsx";
import "./RiskGauge.css";

const TICKS = 51;
// Same colours as --risk-low, --risk-mod and --risk-high in tokens.css (numbers here, because they are blended below).
export const STOPS = [[0, [47, 174, 107]], [0.4, [230, 163, 30]], [0.7, [240, 100, 60]], [1, [229, 72, 77]]];
const CHIP = { Low: "chip-low", Moderate: "chip-mod", High: "chip-high" };

export function categoryClass(category) {
  return CHIP[category] ?? "";
}

/** Colour at t (0-1) between the green, amber, orange and red stops. */
function tickColour(t) {
  for (let i = 1; i < STOPS.length; i++) {
    const [a, from] = STOPS[i - 1];
    const [b, to] = STOPS[i];
    if (t <= b) {
      const k = (t - a) / (b - a);
      return `rgb(${from.map((c, j) => Math.round(c + (to[j] - c) * k)).join(",")})`;
    }
  }
  return "rgb(229,72,77)";
}

/** A printed number that follows an element's gauge-sweep animation (0 to 1), so everything on that sweep agrees. */
export function useMovingNumber(svg, from, percent, places = 0) {
  const [shown, setShown] = useState(from ?? percent);
  useLayoutEffect(() => {
    if (from === undefined) return undefined;
    let frame;
    const started = performance.now();
    const step = () => {
      const sweep = parseFloat(getComputedStyle(svg.current).getPropertyValue("--sweep"));
      if (Number.isNaN(sweep) || performance.now() - started > 2500) return setShown(percent);
      frame = requestAnimationFrame(step);
      return setShown(Number((sweep * 100).toFixed(places)));
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [svg, from, percent, places]);
  return from === undefined ? percent : shown;
}

/** from: with detailed, the marker and the number start at this percent instead of 0. Both ends come from the backend.
    detailed: the desktop result page. Marks where Moderate and High start and shows the score as a white bar on the arc.
    places: decimals to print. The simulator uses 1, so its two scores and their difference add up. */
export default function RiskGauge({ percent, category, size = "large", detailed = false, from, places = 0 }) {
  const svg = useRef(null);
  const shown = useMovingNumber(svg, from, percent, places);
  const value = percent / 100;
  const cx = 200, cy = detailed ? 226 : 210, inner = 150, outer = 190;
  const at = (radius, t) => [cx + radius * Math.cos(Math.PI * (1 - t)), cy - radius * Math.sin(Math.PI * (1 - t))];
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const t = i / (TICKS - 1);
    const angle = Math.PI * (1 - t);
    const on = t <= value + 1e-9;
    if (detailed) {
      const [[x1, y1], [x2, y2]] = [at(inner, t), at(i === 20 || i === 35 ? outer + 8 : outer, t)]; // longer at 40% and 70%
      const line = { x1, y1, x2, y2 };
      return (
        <g key={i} className="gauge-tick">
          <line className="gauge-track" style={{ "--tone": tickColour(t) }} {...line} />
          {on && <line className="gauge-lit" style={{ "--t": t }} stroke={tickColour(t)} {...line} />}
        </g>
      );
    }
    const long = i % 10 === 0;
    const r1 = long ? inner - 10 : inner;
    return (
      <line key={i} className="gauge-tick" data-on={on} x1={cx + r1 * Math.cos(angle)} y1={cy - r1 * Math.sin(angle)}
        x2={cx + outer * Math.cos(angle)} y2={cy - outer * Math.sin(angle)} stroke={tickColour(t)}
        strokeWidth={long ? 6 : 5} strokeLinecap="round" opacity={on ? 1 : 0.18} />
    );
  });
  const place = Math.min(Math.max(value, 0), 1);
  const needle = Math.PI * (1 - place);
  const [markX1, markY1] = at(inner - 8, place);
  const [markX2, markY2] = at(outer + 6, place);

  return (
    <figure className={`gauge gauge-${size}${detailed ? " gauge-detailed" : ""}`}>
      <div className="gauge-dial">
        <svg ref={svg} style={detailed ? { "--score": place, "--from": (from ?? 0) / 100 } : undefined} viewBox={detailed ? "0 0 400 260" : "0 0 400 230"} role="img" aria-label={t("Risk gauge: {percent} percent, {category} risk", { percent: percent.toFixed(places), category: t(category) })}>
          {ticks}
          {detailed && [0, 40, 70, 100].map((mark) => {
            const [x, y] = mark % 100 ? at(outer + 23, mark / 100) : [at((inner + outer) / 2, mark / 100)[0], cy + 26];
            return <text key={mark} className="gauge-mark" x={x} y={y + (mark % 100 ? 5 : 0)} textAnchor="middle">{mark}</text>;
          })}
          {detailed ? (
            <g className="gauge-needle">
              <line className="gauge-needle-gap" x1={markX1} y1={markY1} x2={markX2} y2={markY2} />
              <line className="gauge-needle-bar" x1={markX1} y1={markY1} x2={markX2} y2={markY2} />
            </g>
          ) : <circle cx={cx + (inner - 26) * Math.cos(needle)} cy={cy - (inner - 26) * Math.sin(needle)} r="7"
            fill="currentColor" />}
        </svg>
        <p className="gauge-read" aria-hidden="true">{shown.toFixed(places)}<span className="unit">%</span></p>
      </div>
      <figcaption>
        <span className={`chip ${categoryClass(category)}`}>{t("{category} risk", { category: t(category) })}</span>
        <span className="gauge-scale" aria-hidden="true">{places ? t("Low under 40% · Moderate from 40% · High from 70%") : t("Low 0–39% · Moderate 40–69% · High 70%+")}</span>
      </figcaption>
    </figure>
  );
}
