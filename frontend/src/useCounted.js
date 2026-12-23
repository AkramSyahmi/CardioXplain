import { useEffect, useRef, useState } from "react";

/**
 * The number as it is shown: it counts quickly to a new value, starting from what is on the screen now. A typed value
 * shows at once. The caller keeps the real value, so a number in between is never saved or sent.
 */
export default function useCounted(value, typed = false) {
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
