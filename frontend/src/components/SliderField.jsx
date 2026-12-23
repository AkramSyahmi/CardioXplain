import { useState } from "react";
import { described } from "../format.js";
import FieldError from "./FieldError.jsx";
import "./SliderField.css";

const signed = (n) => `${n < 0 ? "−" : "+"}${Math.abs(Number(n.toFixed(1)))}`;

/**
 * A number box and a slider for the same value, with a mark at the original value.
 * easy: where the slider ends for everyday values. The box takes every value up to max, and the slider then grows to max.
 * goal: [value, text] shown under the track. The API still decides what is valid.
 */
export default function SliderField({ name, label, unit, min = 0, max, easy = max, step = 1, goal, value, original, fields, onChange }) {
  const number = value === "" ? original : Number(value);
  const [end, setEnd] = useState(original > easy ? max : easy);
  if (number > end && end !== max) setEnd(max); // stays wide, so the track never changes size under the pointer
  const at = (n) => Math.min(Math.max((n - min) / (end - min), 0), 1);
  const change = number - original;

  function slide(event) {
    const next = Number(event.target.value);
    // An original between two steps (92.3 kg) can still be reached with the slider.
    onChange(name, String(next === min + Math.round((original - min) / step) * step ? original : next));
  }

  return (
    <div className="field slider-field">
      <div className="slider-head">
        <label htmlFor={name}>{label} <span className="label-unit">{unit}</span></label>
        <input id={name} name={name} type="number" inputMode="decimal" value={value}
          onChange={(event) => onChange(name, event.target.value)} {...described(fields, name, `${name}-original`)} />
      </div>
      <div className="slider" style={{ "--at": at(number), "--was": at(original) }}>
        <input type="range" aria-label={`${label} ${unit}, slider`} aria-valuetext={`${number} ${unit}`}
          min={min} max={end} step={step} value={number} onChange={slide} />
        <span className="slider-track" aria-hidden="true" />
        <span className="slider-was" aria-hidden="true" />
        <span className="slider-thumb" aria-hidden="true" />
      </div>
      <div className="slider-scale" aria-hidden="true">
        <span>{min}</span>
        {goal && end !== max && <span className="slider-goal" style={{ "--at": at(goal[0]) }}>{goal[1]}</span>}
        <span>{end}</span>
      </div>
      <p id={`${name}-original`} className="slider-compare">
        <span>{value === "" ? `Empty: ${original} will be used` : `Your assessment: ${original}`}</span>{" "}
        {change !== 0 && !Number.isNaN(change) && <b>{signed(change)} {unit}</b>}
      </p>
      <FieldError fields={fields} name={name} />
    </div>
  );
}
