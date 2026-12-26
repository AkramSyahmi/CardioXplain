// Six short steps that point at the menu. It never opens a page, sends a form or asks the AI.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../i18n.jsx";
import { place } from "../tour.jsx";
import "./GuidedTour.css";

/** hasResults: people with an assessment read about their own results, new people about what comes after the first one. */
function tourSteps(hasResults) {
  return [
    { to: "/dashboard", title: t("Welcome to CardioXplain"),
      text: hasResults ? t("CardioXplain explains your estimated heart risk and helps you plan healthier days. Your latest result and today's tasks are here on the Dashboard. It is for education, not a diagnosis.")
        : t("CardioXplain helps you understand your heart risk. Answer a few questions, see your estimate and the reasons, then plan healthier days. It is for education, not a diagnosis.") },
    { to: "/assessment", title: t("Start with an assessment"),
      text: hasResults ? t("Enter your health measurements and habits here again when something changes. Each assessment gives you a new, saved estimate.")
        : t("Enter health measurements, such as weight and blood pressure, and your daily habits here. If you do not know your blood pressure, cholesterol or glucose, choose \"I don't know\".") },
    { to: "/history", title: t("Understand your results"),
      text: hasResults ? t("All your assessments are kept here. Open one to see which factors raised or lowered that estimate.")
        : t("Your results will be kept here. Open one to see which factors raised or lowered the estimate.") },
    { to: "/simulator", title: t("Explore different habits"),
      text: hasResults ? t("Change habits such as smoking or exercise and see how the model responds. It does not predict what will happen to you.")
        : t("After your first assessment, change habits such as smoking or exercise and see how the model responds. It does not predict what will happen to you.") },
    { to: "/plan", title: t("Turn insights into action"),
      text: hasResults ? t("Get daily tasks for meals, exercise, water and sleep, based on your latest assessment. Tick them off to follow your progress.")
        : t("After your first assessment, get daily tasks for meals, exercise, water and sleep that suit you. Tick them off to follow your progress.") },
    { to: "/navigator", title: t("Ask health-related questions"),
      text: t("Ask the AI assistant about heart health and your latest result. Its answers can be wrong and it cannot diagnose. For any health concern, see a doctor.") },
  ];
}

const visibleBox = (element) => {
  const box = element?.getBoundingClientRect();
  return box?.width && box.height ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
};

export default function GuidedTour({ hasResults, returnTo, onClose }) {
  const [step, setStep] = useState(0);
  const [spot, setSpot] = useState(null); // the highlighted menu item; null when it cannot be seen
  const [corner, setCorner] = useState(null);
  const [moving, setMoving] = useState(false); // the first position is not a movement
  const layer = useRef(null);
  const card = useRef(null);
  const next = useRef(null);
  const steps = tourSteps(hasResults);
  const last = steps.length - 1;
  const { to, title, text } = steps[step];

  function go(to) {
    if (to < 0 || to > last) return;
    setMoving(true);
    setStep(to);
    if (to === 0) next.current.focus(); // Back leaves the card
  }

  // The page behind cannot be clicked, reached with Tab or read out while the tour is open.
  useEffect(() => {
    const behind = [...document.body.children].filter((element) => element !== layer.current && !element.inert);
    for (const element of behind) element.inert = true;
    next.current.focus({ preventScroll: true });
    return () => {
      for (const element of behind) element.inert = false;
      document.getElementById(returnTo)?.focus({ preventScroll: true });
    };
  }, [returnTo]);

  useLayoutEffect(() => {
    const target = document.querySelector(`.mainnav a[href="${to}"]`);
    function update() {
      const box = visibleBox(target);
      setSpot(box);
      setCorner(place(box, { width: card.current.offsetWidth, height: card.current.offsetHeight },
        { width: document.documentElement.clientWidth, height: window.innerHeight }));
    }
    target?.scrollIntoView?.({ block: "nearest" }); // very short windows: the menu scrolls by itself
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    // The menu can change its width after the window did (the sidebar glides).
    const sizes = window.ResizeObserver && new ResizeObserver(update);
    if (target) sizes?.observe(target);
    sizes?.observe(card.current);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      sizes?.disconnect();
    };
  }, [to]);

  function onKeyDown(event) {
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowRight") go(step + 1);
    else if (event.key === "ArrowLeft") go(step - 1);
    else if (event.key === "Tab") {
      const buttons = [...card.current.querySelectorAll("button")];
      const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
      if (document.activeElement !== edge && card.current.contains(document.activeElement)) return;
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  }
  const keys = useRef(null);
  useEffect(() => { keys.current = onKeyDown; });
  useEffect(() => {
    const listen = (event) => keys.current(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  return createPortal(
    <div className={`tour${spot ? "" : " tour-plain"}${moving ? " tour-moving" : ""}`} ref={layer}>
      {spot && <div className="tour-spot" style={{ width: spot.width, height: spot.height, transform: `translate(${spot.left}px, ${spot.top}px)` }} />}
      <section className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" ref={card}
        style={corner ? { transform: `translate(${corner.left}px, ${corner.top}px)` } : { visibility: "hidden" }}>
        <div className="tour-head">
          <span aria-hidden="true">{t("{n} of {total}", { n: step + 1, total: steps.length })}</span>
          {step < last && <button type="button" className="tour-skip" onClick={onClose}>{t("Skip Tour")}</button>}
        </div>
        <div className="tour-progress" aria-hidden="true"><span style={{ transform: `scaleX(${(step + 1) / steps.length})` }} /></div>
        <div className="tour-words" aria-live="polite" aria-atomic="true">
          {/* The key fades each step in. */}
          <div key={step}>
            <span className="visually-hidden">{t("Step {n} of {total}", { n: step + 1, total: steps.length })}</span>
            <h2 id="tour-title">{title}</h2>
            <p id="tour-text">{text}</p>
          </div>
        </div>
        <div className="tour-buttons">
          {step > 0 && <button type="button" className="btn btn-light" onClick={() => go(step - 1)}>{t("Back")}</button>}
          <button type="button" ref={next} onClick={() => (step === last ? onClose() : go(step + 1))}>{step === last ? t("Finish") : t("Next")}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
