// Shared display helpers.
import { locale, t } from "./i18n.jsx";

/** "2026-06-12T08:48:00" -> "12 Jun 2026, 08:48" */
export function formatDateTime(iso) {
  return new Date(iso).toLocaleString(locale(), {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
}

/** "2026-06-12T08:48:00" -> "12 Jun 2026" */
export function formatDate(iso) {
  return new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
}

/** "2026-11-16" (a calendar date, no time) -> "Mon 16 Nov 2026" */
export function formatDay(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale(), {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  }).replace(",", "");
}

const YES_NO_FIELDS = ["smoke", "alco", "active"];
const GENDER = { male: "Male", female: "Female" };
const LEVEL = { 1: "Normal", 2: "Above normal", 3: "Well above normal" };

/** The user's value in plain words, e.g. smoke 0 -> "No", cholesterol 2 -> "Above normal". */
export function displayValue(feature, value) {
  if (YES_NO_FIELDS.includes(feature)) return value ? t("Yes") : t("No");
  if (feature === "gender") return t(GENDER[value] ?? value);
  if (feature === "cholesterol" || feature === "gluc") return t(LEVEL[value] ?? value);
  return value;
}

const UNITS = { age: "years", height: "cm", weight: "kg", bmi: "kg/m²", ap_hi: "mmHg", ap_lo: "mmHg" };

/** The value with its unit: "120 mmHg", "58 years", "Normal". */
export function valueWithUnit(feature, value) {
  return [displayValue(feature, value), t(UNITS[feature])].filter((part) => part !== undefined).join(" ");
}

/** A SHAP effect in percentage points: 0.041 -> "+4.1 pts". Anything that rounds to 0.0 has no sign. */
export function effectText(shap) {
  const points = Math.abs(shap * 100).toFixed(1);
  return t("{points} pts", { points: points === "0.0" ? points : `${shap < 0 ? "−" : "+"}${points}` });
}

/** "up", "down" or "none", by the same rounding. */
export function effectTone(shap) {
  if (Math.abs(shap * 100).toFixed(1) === "0.0") return "none";
  return shap > 0 ? "up" : "down";
}

export function effectWord(shap) {
  return { none: t("No effect"), up: t("Raises estimate"), down: t("Lowers estimate") }[effectTone(shap)];
}

const LOG_ACTIONS = {
  LOGIN: "Signed in", LOGIN_FAILED: "Sign-in failed", REGISTER: "Registered", PRIVACY_ACCEPTED: "Privacy Notice accepted", PREDICT: "Risk assessment",
  SIMULATE: "What-If simulation", NAVIGATOR: "Care Navigator question", HEALTH_PLAN: "Health plan created",
  CREATE_USER: "User created", CREATE_ADMIN: "Administrator created", CHANGE_ROLE: "Role changed",
  ACTIVATE_USER: "User activated", DEACTIVATE_USER: "User deactivated", RESET_PASSWORD: "Password reset",
  LLM_CALL: "LLM call", LLM_UNSAFE: "Unsafe LLM reply blocked", LLM_BAD_PLAN: "LLM plan rejected",
};

/** Activity log code -> plain words; a new code still reads normally ("SOME_CODE" -> "Some code"). */
export function logAction(code) {
  const words = code.replaceAll("_", " ").toLowerCase();
  return LOG_ACTIONS[code] ? t(LOG_ACTIONS[code]) : words.charAt(0).toUpperCase() + words.slice(1);
}

/** "prediction_id=26 length=7" -> "Assessment #26, 7-day plan" */
export function logDescription(text) {
  return t(text ?? "")
    .replace(/prediction_id=(\d+)/, (_, id) => t("Assessment #{id}", { id }))
    .replace(/version=(\S+)/, (_, version) => t("Version {version}", { version }))
    .replace(/user_id=(\d+)/, (_, id) => t("User #{id}", { id }))
    .replace(/ length=(\d+)/, (_, days) => `, ${t("{days}-day plan", { days })}`)
    .replace(/ week=(\d+)/, (_, week) => `, ${t("week {week}", { week })}`)
    .replace(/^failed: no reply within (\d+) s$/, (_, seconds) => t("failed: no reply within {seconds} s", { seconds }))
    .replace(/^failed: /, `${t("failed")}: `)
    .replace(/ role=/, ", ")
    .replace(/(\d) (\w+)->(\w+)/, (_, id, from, to) => `${id}, ${t("{first} to {last}", { first: from, last: to })}`)
    .replaceAll("general_user", t("General User"))
    .replace(/\badmin\b/g, t("Administrator"))
    .replace(/^[a-z]/, (letter) => letter.toUpperCase());
}

/** Time from one date-time to a later one in its biggest whole unit, e.g. "10 minutes", "3 days". */
export function timeBetween(earlier, later) {
  const minutes = Math.floor((new Date(later) - new Date(earlier)) / 60000);
  const [size, unit] = [[60 * 24, "day"], [60, "hour"], [1, "minute"]].find(([size]) => minutes >= size) ?? [];
  if (!unit) return t("Less than a minute");
  const count = Math.floor(minutes / size);
  return `${count} ${t(`${unit}${count === 1 ? "" : "s"}`)}`;
}

/** Difference in percentage points: -5 and "highest" -> "5 pts below highest". */
export function pointsVersus(difference, base) {
  const values = { n: Math.abs(difference), base: t(base) };
  if (difference === 0) return t("Same as {base}", values);
  if (values.n === 1) return difference > 0 ? t("{n} pt above {base}", values) : t("{n} pt below {base}", values);
  return difference > 0 ? t("{n} pts above {base}", values) : t("{n} pts below {base}", values);
}

/** Average of whole risk percents, rounded down like every other risk percent (CHANGES.md #27). */
export function averagePercent(percents) {
  return Math.floor(percents.reduce((sum, p) => sum + p, 0) / percents.length);
}

/** "blood pressure, cholesterol and glucose": the measurements the user did not know. */
export function estimatedNames(fields) {
  const names = [["ap_", "blood pressure"], ["cholesterol", "cholesterol"], ["gluc", "glucose"]]
    .filter(([start]) => fields.some((field) => field.startsWith(start))).map(([, name]) => t(name));
  return names.join(", ").replace(/, ([^,]*)$/, ` ${t("and")} $1`);
}

/** Links a form box to its error and help text for screen readers. */
export function described(fields, name, ...helpIds) {
  return { "aria-invalid": Boolean(fields[name]),
    "aria-describedby": [fields[name] && `${name}-error`, ...helpIds].filter(Boolean).join(" ") || undefined };
}

/** "Ali bin Ahmad" -> "AB", for avatars. */
export function initials(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

/** BMI group in plain words (WHO adult cut-offs: 18.5, 25, 30). */
export function bmiRange(bmi) {
  if (bmi < 18.5) return t("underweight");
  if (bmi < 25) return t("healthy range");
  return bmi < 30 ? t("overweight") : t("obese");
}

const ADVICE = /professional|doctor|clinic|diagnos|educational? |get(ting)? .*(measured|checked)|profesional|doktor|klinik|pendidikan|dapatkan .*(diukur|diperiksa)/i;

/**
 * Splits the written explanation into its opening, its factors and its closing advice, in the same order and with
 * every word kept. Returns null when the text is too short or has a layout of its own; then it is shown as it is.
 */
export function groupNarrative(text) {
  if (/^\s*([-*#>]|\d+\.)\s/m.test(text)) return null;
  const sentences = text.trim().split(/(?<=[.!?][*"')]*)\s+(?=[*"'(]*[A-Z])/);
  let end = sentences.length;
  while (end > 1 && ADVICE.test(sentences[end - 1])) end -= 1;
  const [opening, ...factors] = sentences.slice(0, end);
  const advice = sentences.slice(end);
  if (!factors.length || !advice.length) return null;
  const paragraphs = [];
  let count = 2;
  for (const sentence of factors) {
    // Two sentences each. In the simulator, general health advice never shares one with what the model did.
    if (count === 2 || /^(Separately|Di luar anggaran)/.test(sentence)) { paragraphs.push(sentence); count = 1; }
    else { paragraphs[paragraphs.length - 1] += ` ${sentence}`; count = 2; }
  }
  const groups = { opening, factors: paragraphs, advice: advice.join(" ") };
  // A bold phrase cut in two would show its stars.
  const cut = [opening, ...paragraphs, groups.advice].some((part) => (part.match(/\*/g) ?? []).length % 2 || part.split("**").length % 2 === 0);
  return cut ? null : groups;
}
