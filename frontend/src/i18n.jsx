// The website's language (CHANGES.md #93). The English text in the pages is the key: t("New Assessment") gives it
// back in English and looks it up in locales/ms.js for Bahasa Melayu. A text without a translation stays English.
import { Fragment, useSyncExternalStore } from "react";
import ms from "./locales/ms.js";

export const LANGUAGES = [["en", "English"], ["ms", "Bahasa Melayu"]];
const KEY = "cx-language"; // kept in this browser, so it also works before signing in

function saved() {
  try {
    return localStorage.getItem(KEY) === "ms" ? "ms" : "en";
  } catch {
    return "en";
  }
}

let current = saved();
const listeners = new Set();
document.documentElement.lang = current; // screen readers choose their voice from this

export const language = () => current;
/** For dates and numbers. */
export const locale = () => (current === "ms" ? "ms-MY" : "en-GB");

export function setLanguage(next) {
  current = next;
  document.documentElement.lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // not remembered, still works for this visit
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The language, for a component that must do something when it changes. AppRoutes uses it to draw every page again. */
export const useLanguage = () => useSyncExternalStore(subscribe, language);

/** t("{done} of {total} done", { done: 2, total: 9 }) */
export function t(text, values = {}) {
  const words = (current === "ms" && Object.hasOwn(ms, text)) ? ms[text] : text;
  return typeof words === "string" ? words.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole) : words;
}

const TAGS = { b: (words) => <b>{words}</b>, strong: (words) => <strong>{words}</strong> };

/** Like t(), for a sentence with <b>bold</b> or other marked parts. tags: { link: (words) => <Link>{words}</Link> }. */
export function rich(text, values, tags) {
  const draw = { ...TAGS, ...tags };
  // Splitting on the tags gives: text, tag name, words inside, text, tag name, ...
  return t(text, values).split(/<(\w+)>(.*?)<\/\1>/).map((part, i, all) => {
    if (i % 3 === 1) return null;
    return i % 3 === 0 ? part : <Fragment key={i}>{draw[all[i - 1]](part)}</Fragment>;
  });
}
