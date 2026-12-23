/** True when the user asks for less motion. CSS does this by itself (base.css); JavaScript has to ask. */
export const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** For scrollTo, scrollBy and scrollIntoView. */
export const scrollBehavior = () => (calm() ? "auto" : "smooth");
