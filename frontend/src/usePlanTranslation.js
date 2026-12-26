import { useEffect, useState } from "react";
import { apiRequest, getToken } from "./api.js";
import { language, useLanguage } from "./i18n.jsx";

const running = new Map();

/**
 * Asks for one saved text in the current language. Two parts of the page asking for the same one share the request.
 * The login is part of the key, so another account never gets an answer that was meant for the one before.
 */
export function translateSaved(path, body) {
  const key = `${getToken()} ${language()} ${path} ${JSON.stringify(body)}`;
  if (!running.has(key)) {
    running.set(key, apiRequest(path, { method: "POST", body }).finally(() => running.delete(key)));
  }
  return running.get(key);
}

/**
 * Weeks saved in the other language are translated one at a time, the current week first. The plan stays readable and
 * its ticks stay. day: only the week with this date (the dashboard). path: where this plan lives in the API. Returns { state: "" | "working" | "failed", retry }.
 */
export default function usePlanTranslation(plan, setPlan, day, path = "/action-plan") {
  const lang = useLanguage();
  const [failed, setFailed] = useState(""); // the language that did not work
  const today = day ?? new Date().toLocaleDateString("en-CA"); // 2026-12-24
  const has = (week) => week.days.some((item) => item.date === today);
  const waiting = (plan?.calendar?.weeks ?? []).filter((week) => week.language && week.language !== lang && (!day || has(week)));
  const next = (waiting.find(has) ?? waiting[0])?.week;
  const id = plan?.generated_at;

  useEffect(() => {
    if (!next || failed === lang) return undefined;
    let wanted = true;
    translateSaved(`${path}/translate`, { week: next })
      .then((data) => {
        if (!wanted) return;
        // Only the words change. A week that was added while waiting is kept.
        const ready = data.plan.calendar.weeks.filter((week) => week.language === lang);
        setPlan((now) => (now?.generated_at !== data.plan.generated_at ? now : { ...now, calendar: { ...now.calendar,
          weeks: now.calendar.weeks.map((week) => ready.find((other) => other.week === week.week) ?? week) } }));
      })
      .catch(() => wanted && setFailed(lang));
    return () => { wanted = false; };
  }, [next, lang, failed, id, setPlan, path]);

  return { state: !next ? "" : failed === lang ? "failed" : "working", retry: () => setFailed("") };
}
