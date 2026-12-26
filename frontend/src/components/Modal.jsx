import { useEffect, useRef } from "react";
import "./Modal.css";

/** A dialog on a dark backdrop. Escape or a click outside closes it; then the focus goes back to the element with the id `returnTo`. */
export default function Modal({ labelledBy, returnTo, onClose, className = "", children }) {
  const dialog = useRef(null);

  useEffect(() => {
    dialog.current.querySelector("[data-first], input")?.focus();
    // Looked up when it closes: a changed account may be drawn again in the other group.
    return () => document.getElementById(returnTo)?.focus();
  }, [returnTo]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      // Keep keyboard focus inside the dialog while it is open.
      const items = [...dialog.current.querySelectorAll("input, select, button")].filter((el) => !el.disabled);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`card modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} ref={dialog}>
        {children}
      </section>
    </div>
  );
}
