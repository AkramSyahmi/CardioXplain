import { useEffect } from "react";

/**
 * Desktop: plays a chart's own CSS animation again when the chart first scrolls into view, so it is not over before
 * anyone sees it. A chart that is never reached is simply finished. With reduced motion there is nothing to play.
 */
export default function useChartsInView(section, active, data) {
  useEffect(() => {
    if (!active || typeof IntersectionObserver === "undefined") return undefined;
    const animations = new Map();
    const observer = new IntersectionObserver((entries) => entries.filter((entry) => entry.isIntersecting).forEach(({ target }) => {
      observer.unobserve(target);
      animations.get(target).forEach((animation) => { animation.currentTime = 0; animation.play(); });
    }));
    section.current.parentElement.querySelectorAll(".auc-scale, .bar, .donut svg").forEach((chart) => {
      animations.set(chart, chart.getAnimations({ subtree: true }));
      observer.observe(chart);
    });
    return () => observer.disconnect();
  }, [section, active, ...data]); // eslint-disable-line react-hooks/exhaustive-deps
}
