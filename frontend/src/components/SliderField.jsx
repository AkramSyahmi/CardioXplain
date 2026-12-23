import { useEffect, useRef, useState } from "react";
import { described } from "../format.js";
import FieldError from "./FieldError.jsx";
import "./SliderField.css";

const signed = (n) => `${n < 0 ? "−" : "+"}${Math.abs(Number(n.toFixed(1)))}`;

/**
 * The number as it is shown: it counts quickly to a value set by the slider or Reset, starting from what is on the
 * screen now. A typed value shows at once. The form always holds the real value, so nothing in between is ever sent.
 */
function useCounted(value, typed) {
  const [shown, setShown] = useState(value);
  const now = useRef(value);
  useEffect(() => {
    const from = Number(now.current), to = Number(value);
    const show = (next) => { now.current = next; setShown(next); };
    if (typed || value === "" || from === to || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      show(value);
      return undefined;
    }
    let started;
    let frame = requestAnimationFrame(function step(time) {
      started ??= time;
      const t = Math.min((time - started) / 220, 1);
      show(t === 1 ? value : String(Math.round(to + (from - to) * (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, typed]);
  return typed ? value : shown;
}

/**
 * A number box and a slider for the same value, with a mark at the original value.
 * easy: where the slider ends for everyday values. The box takes every value up to max, and the slider then grows to max.
 * goal: [value, text] shown under the track. The API still decides what is valid.
 */
export default function SliderField({ name, label, unit, min = 0, max, easy = max, step = 1, goal, value, original, fields, onChange }) {
  const [typed, setTyped] = useState(false);
  const slider = useRef(null);
  const shown = useCounted(value, typed);
  const number = value === "" ? original : Number(value);
  const [end, setEnd] = useState(original > easy ? max : easy);
  if (number > end && end !== max) setEnd(max); // stays wide, so the track never changes size under the pointer
  const at = (n) => Math.min(Math.max((n - min) / (end - min), 0), 1);
  const change = (shown === "" ? original : Number(shown)) - original;

  function slide(event) {
    const next = Number(event.target.value);
    setTyped(false);
    // An original between two steps (92.3 kg) can still be reached with the slider.
    onChange(name, String(next === min + Math.round((original - min) / step) * step ? original : next));
  }

  // The value moves in steps, but the handle stays under the pointer. When it is let go it settles on its step.
  function drag(event) {
    if (event.button !== 0) return;
    const box = slider.current;
    const handle = box.querySelector(".slider-thumb");
    const { left, width } = box.getBoundingClientRect();
    const size = handle.offsetWidth, centre = left + handle.offsetLeft + size / 2;
    const held = Math.abs(event.clientX - centre) <= size / 2 ? event.clientX - centre : 0; // where the handle was taken
    const move = ({ clientX }) => box.style.setProperty("--live", Math.min(Math.max((clientX - held - left - size / 2) / (width - size), 0), 1));
    const stop = () => {
      box.style.removeProperty("--live");
      delete box.dataset.held;
      window.removeEventListener("pointermove", move);
      ["pointerup", "pointercancel", "blur"].forEach((name) => window.removeEventListener(name, stop));
    };
    box.dataset.held = "";
    move(event);
    window.addEventListener("pointermove", move);
    ["pointerup", "pointercancel", "blur"].forEach((name) => window.addEventListener(name, stop));
  }

  return (
    <div className="field slider-field">
      <div className="slider-head">
        <label htmlFor={name}>{label} <span className="label-unit">{unit}</span></label>
        <input id={name} name={name} type="number" inputMode="decimal" value={shown}
          onChange={(event) => { setTyped(true); onChange(name, event.target.value); }} {...described(fields, name, `${name}-original`)} />
      </div>
      <div className="slider" ref={slider} onPointerDown={drag} style={{ "--at": at(number), "--was": at(original) }}>
        <input type="range" aria-label={`${label} ${unit}, slider`} aria-valuetext={`${number} ${unit}`}
          min={min} max={end} step={step} value={number} onChange={slide} />
        <span className="slider-track" aria-hidden="true"><i /></span>
        <span className="slider-was" aria-hidden="true" />
        <span className="slider-thumb" aria-hidden="true" />
      </div>
      <div className="slider-scale" aria-hidden="true">
        <span>{min}</span>
        {goal && end !== max && <span className="slider-goal" style={{ "--at": at(goal[0]) }}>{goal[1]}</span>}
        <span>{end}</span>
      </div>
      <p id={`${name}-original`} className="slider-compare">
        <span>{value === "" ? `Empty: ${original} will be used` : <>Your assessment: <strong>{original}</strong></>}</span>{" "}
        <b className={change ? "is-changed" : undefined}>{change ? `${signed(change)} ${unit}` : "No change"}</b>
      </p>
      <FieldError fields={fields} name={name} />
    </div>
  );
}
