import { useEffect } from "react";

/** Desktop: when a row of a SHAP chart in this box first scrolls into view, its bar grows from its starting point, then its link line shows. */
export default function useGrowingBars(box, active) {
  useEffect(() => {
    if (!active || typeof IntersectionObserver === "undefined") return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const observer = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach(({ target }, i) => {
        observer.unobserve(target);
        const delay = i * 70;
        const bar = target.querySelector(".ledger-seg");
        // Clipped, not scaled, so the round ends keep their shape.
        bar?.animate([{ clipPath: bar.classList.contains("down") ? "inset(0 0 0 100% round 6px)" : "inset(0 100% 0 0 round 6px)" },
          { clipPath: "inset(0 0 0 0 round 6px)" }], { duration: 700, delay, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" });
        target.querySelector(".ledger-link, .ledger-you").animate([{ opacity: 0 }, { opacity: 1 }],
          { duration: 300, delay: delay + 250, easing: "ease-out", fill: "backwards" });
      });
    });
    box.current.querySelectorAll(".ledger-bar").forEach((bar) => observer.observe(bar));
    return () => observer.disconnect();
  }, [box, active]);
}
