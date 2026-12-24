"""LLM explanations (section 3.2.8). Uses an OpenAI-compatible server set in .env (CHANGES.md #6)."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout

from flask import current_app
from openai import OpenAI

from app.models import log_event
from ml.features import risk_percent

DISCLAIMER = "This result is for educational purposes only and does not replace professional medical advice."

DISCLAIMER_MS = "Keputusan ini untuk tujuan pendidikan sahaja dan tidak menggantikan nasihat perubatan profesional."

# Safety instruction added to every prompt (3.2.8.1 point 4, NFR09).
SAFETY_RULES = (
    "Safety rules: You give general health education only. Do not diagnose any disease, "
    "do not name or recommend medicines, doses or treatments, and do not give emergency advice. "
    "Always remind the user to consult a healthcare professional for medical advice."
)

# Basic safety filter for LLM output (3.2.8.2 step 4).
UNSAFE_PATTERNS = [
    re.compile(pattern, re.IGNORECASE) for pattern in (
        r"you have been diagnosed", r"you have (a )?(heart|cardiovascular) disease",
        r"\b(i|we)\s+(will\s+|would\s+)?prescribe\b", r"\bdosage\b",
        r"\b\d+(\.\d+)?\s?mg\b(?!\s?/)",  # a dose like "50 mg", but not a unit like "200 mg/dL"
        # The same rules in Malay (CHANGES.md #93).
        r"anda\s+(telah\s+|sudah\s+)?didiagnos",
        r"anda\s+(memang\s+|sudah\s+|telah\s+)?(menghidapi?|mempunyai|mengalami|ada)\s+(penyakit\s+)?(jantung|kardiovaskular)\b",
        r"\b(saya|kami)\s+(akan\s+)?(mem)?preskripsi", r"\bdos\s+(ubat|harian)\b", r"\b\d+([.,]\d+)?\s?miligram\b",
    )
]


# What the percentage is (CHANGES.md #96). Without this the AI often called it a 10-year risk.
RISK_MEANING = (
    "About the risk percentage: it is the model's estimate of how likely it is that cardiovascular disease is present "
    "now. It is not a diagnosis. It is not a forecast, and it has no time period: never link it to 10 years, any other "
    "number of years, the future or developing a disease later. "
)

# An explanation of a result that still sounds like a forecast. Only used for explanations: in the Care Navigator a
# sentence like "10 years after you stop smoking" can be correct.
FORECAST_PATTERNS = [
    re.compile(pattern, re.IGNORECASE) for pattern in (
        r"\b(10|ten)[\s\-\u2010-\u2013]*years?\b", r"\b(next|coming|within)\s+(\w+\s+){0,2}(years?|decades?)\b",
        r"\blater\s+develop", r"\bwould\b[^.]{0,25}\bdevelop", r"\b(chances?|likely|likelihood|probability)\b[^.]{0,60}\bdevelop",
        r"\b(10|sepuluh)\s+tahun\b", r"\btahun(-tahun)?\s+(akan\s+datang|hadapan)\b", r"\bmasa\s+(hadapan|depan)\b",
        r"\bakan\s+menghidapi?\b",
    )
]


# Added to the prompt when the user chose Bahasa Melayu (CHANGES.md #93). The word list keeps the AI's terms the same as
# the website's (frontend/src/locales/ms.js).
MALAY_RULE = (
    "\nLanguage: write your whole reply in natural, everyday Malaysian Bahasa Melayu, like a leaflet from a Malaysian "
    "health clinic. Do not translate word by word and do not use Indonesian words. Call the user 'anda'. Use these "
    "terms: cardiovascular disease = penyakit kardiovaskular, risk = risiko, Low = Rendah, Moderate = Sederhana, "
    "High = Tinggi, estimate = anggaran, percentage points = mata peratusan, systolic blood pressure = tekanan darah "
    "sistolik, diastolic blood pressure = tekanan darah diastolik, cholesterol = kolesterol, glucose = glukosa, "
    "Above normal = Melebihi normal, Well above normal = Jauh melebihi normal, assumed value = nilai andaian, "
    "healthcare professional = profesional kesihatan, brisk walk = berjalan pantas."
)
LANGUAGE_RULES = {"en": "", "ms": MALAY_RULE}
SHORT_REPLY = {"en": 400, "ms": 700}  # tokens: the same text needs more of them in Malay

CATEGORIES_MS = {"Low": "Rendah", "Moderate": "Sederhana", "High": "Tinggi"}
LABELS_MS = {
    "age": "umur", "gender": "jantina", "height": "tinggi", "weight": "berat badan",
    "bmi": "indeks jisim badan (BMI)", "ap_hi": "tekanan darah sistolik", "ap_lo": "tekanan darah diastolik",
    "cholesterol": "tahap kolesterol", "gluc": "tahap glukosa", "smoke": "merokok",
    "alco": "pengambilan alkohol", "active": "aktiviti fizikal",
}


# Note: 4 worker threads, so at most 4 short LLM calls run at once. Increase if many users test together.
_executor = ThreadPoolExecutor(max_workers=4)
# Calendar plans are long and slow (up to 45 s), so they get their own threads and cannot block
# risk narratives and the navigator.
_plan_executor = ThreadPoolExecutor(max_workers=2)


class LLMUnavailable(Exception):
    """The LLM could not give a usable reply (network error, timeout, empty reply)."""


def chat(system, messages, long_reply=False, max_tokens=400):
    """Send one conversation to the LLM and return the reply text.

    NFR02: the reply must come within LLM_TIMEOUT_SECONDS (10 s) in total. The client's own
    timeout only limits the wait between pieces of data, so the call runs in a worker thread
    with an overall deadline. One attempt only: retries could keep the user waiting ~30 s.
    long_reply=True (the calendar plan) allows 8000 tokens, a 45 s deadline and uses the plan threads.
    It also turns on JSON mode: without it, long plan JSON sometimes came back with a missing brace.
    """
    config = current_app.config
    deadline = config["LLM_PLAN_TIMEOUT_SECONDS"] if long_reply else config["LLM_TIMEOUT_SECONDS"]
    max_tokens = 8000 if long_reply else max_tokens  # 400 keeps normal replies short and fast
    json_mode = {"response_format": {"type": "json_object"}} if long_reply else {}
    try:
        client = OpenAI(api_key=config["LLM_API_KEY"], base_url=config["LLM_BASE_URL"],
                        timeout=deadline, max_retries=0)
        future = (_plan_executor if long_reply else _executor).submit(
            client.chat.completions.create,
            model=config["LLM_MODEL"],
            max_tokens=max_tokens,
            messages=[{"role": "system", "content": system}, *messages],
            **json_mode,
        )
        response = future.result(timeout=deadline)
        text = (response.choices[0].message.content or "").strip()
    except FutureTimeout as error:
        future.cancel()  # drops it if still waiting for a free thread (a running call cannot be stopped)
        log_event("LLM_CALL", f"failed: no reply within {deadline} s")
        raise LLMUnavailable("timeout") from error
    except Exception as error:  # any failure (network, bad reply shape) means "unavailable", never a crash
        log_event("LLM_CALL", f"failed: {type(error).__name__}")
        raise LLMUnavailable(str(error)) from error
    if not text:
        log_event("LLM_CALL", "failed: empty reply")
        raise LLMUnavailable("empty reply")
    log_event("LLM_CALL", "success")
    return text


def is_safe(text):
    return not any(pattern.search(text) for pattern in UNSAFE_PATTERNS)


def is_forecast(text):
    return any(pattern.search(text) for pattern in FORECAST_PATTERNS)


def _percent(score):
    return risk_percent(score)


def _factor_lines(top, estimated=()):
    return "\n".join(
        f"- {item['label']} (value: {item['value']}{', assumed, not measured' if item['feature'] in estimated else ''}): "
        f"{'raises' if item['shap'] > 0 else 'lowers'} the risk by {abs(item['shap']) * 100:.1f} percentage points"
        for item in top[:3]
    )


YES_NO = {0: "No", 1: "Yes"}
AMOUNT_LABELS = {"cigarettes_per_day": "Cigarettes per day", "drinks_per_week": "Alcoholic drinks per week",
                 "activity_minutes": "Exercise minutes per week"}


def _lifestyle_lines(v):
    """Lifestyle in words, using the amounts when known (CHANGES.md #24), else Yes/No."""
    smoking = (f"{v['cigarettes_per_day']} cigarettes per day" if v.get("cigarettes_per_day") is not None
               else YES_NO[v["smoke"]])
    alcohol = (f"{v['drinks_per_week']} drinks per week" if v.get("drinks_per_week") is not None
               else YES_NO[v["alco"]])
    activity = (f"{v['activity_minutes']} minutes of moderate exercise per week "
                f"({'meets' if v['active'] else 'below'} the 150-minute WHO guideline)"
                if v.get("activity_minutes") is not None else YES_NO[v["active"]])
    return [f"- Smoking: {smoking}", f"- Alcohol intake: {alcohol}", f"- Physical activity: {activity}"]


LEVELS = {1: "Normal", 2: "Above normal", 3: "Well above normal"}


def _in_words(item):
    """A factor with its stored code in words, e.g. cholesterol 2 -> "Above normal", smoke 0 -> "No"."""
    words = {"cholesterol": LEVELS, "gluc": LEVELS, "smoke": YES_NO, "alco": YES_NO, "active": YES_NO}
    return {**item, "value": words.get(item["feature"], {}).get(item["value"], item["value"])}


def _estimated_labels(estimated, lang="en"):
    if lang == "ms":
        return ", ".join(LABELS_MS[name] for name in estimated)
    from ml.features import FEATURE_LABELS
    return ", ".join(FEATURE_LABELS[name].lower() for name in estimated)


def _estimated_rule(estimated):
    return (f"The user did not know these values, so typical values were assumed: {_estimated_labels(estimated)}. "
            "Whenever you mention one of them, call it an assumed value. Never present it as the user's own "
            "reading, and never call it normal, healthy, good or high for this user, because nobody measured it. ")


def fallback_narrative(risk_score, category, top, estimated=(), lang="en"):
    """Pre-written explanation used when the LLM is unavailable or unsafe (3.2.8.2 step 6)."""
    if lang == "ms":
        text = f"Anggaran risiko kardiovaskular anda ialah {CATEGORIES_MS[category]} ({_percent(risk_score)}%). "
        if top:
            direction = "meningkatkan" if top[0]["shap"] > 0 else "menurunkan"
            text += (f"Faktor yang paling mempengaruhi keputusan ini ialah {LABELS_MS[top[0]['feature']]}, "
                     f"yang {direction} risiko anda. ")
        if estimated:
            text += (f"Keputusan ini menggunakan nilai lazim untuk: {_estimated_labels(estimated, lang)}. "
                     "Nilai ini bukan bacaan anda sendiri. Keputusan akan lebih tepat jika anda membuat pemeriksaan. ")
        return text + DISCLAIMER_MS + " Sila berunding dengan profesional kesihatan."
    text = f"Your predicted cardiovascular risk is {category} ({_percent(risk_score)}%). "
    if top:
        direction = "increased" if top[0]["shap"] > 0 else "lowered"
        text += f"The factor that most affected this result is {top[0]['label']}, which {direction} your risk. "
    if estimated:
        text += (f"This result is estimated because typical values were assumed for: {_estimated_labels(estimated)}. "
                 "They are not your own readings. Getting these measured would make it more accurate. ")
    return text + DISCLAIMER + " Please consult a healthcare professional."


def risk_narrative(risk_score, category, top, estimated=(), values=None, lang="en"):
    """Plain-language explanation of a risk result (UC-400). Returns (text, source)."""
    system = ("You are a health assistant that explains cardiovascular disease risk results "
              "to a general audience with no medical training. " + RISK_MEANING + SAFETY_RULES + LANGUAGE_RULES[lang])
    prompt = (
        f"Predicted risk category: {category}\n"
        f"Model's estimate that cardiovascular disease is present now: {_percent(risk_score)}%\n"
        + (f"Top contributing factors (from SHAP):\n{_factor_lines([_in_words(item) for item in top], estimated)}\n" if top else "")
        + ("Lifestyle (cigarettes per day change the score; for alcohol the model only uses Yes/No, and for exercise "
           "only whether it reaches 150 minutes a week):\n"
           + "\n".join(_lifestyle_lines(values)) + "\n" if values else "")
        + (_estimated_rule(estimated) +
           "Say that the result is an estimate and suggest getting these values measured.\n" if estimated else "")
        + "Write one short paragraph (about 80-120 words) in simple, non-technical language that "
          "explains what this result means and which factors affected it most. "
          "End by recommending the user consult a healthcare professional."
    )
    try:
        text = chat(system, [{"role": "user", "content": prompt}], max_tokens=SHORT_REPLY[lang])
    except LLMUnavailable:
        return fallback_narrative(risk_score, category, top, estimated, lang), "fallback"
    if not is_safe(text) or is_forecast(text):
        log_event("LLM_UNSAFE", "risk narrative replaced by fallback")
        return fallback_narrative(risk_score, category, top, estimated, lang), "fallback"
    return text, "llm"


def _describe_changes(changes):
    from ml.features import FEATURE_LABELS
    lines = []
    amounts = {"smoke": "cigarettes_per_day", "alco": "drinks_per_week", "active": "activity_minutes"}
    for name, (before, after) in changes.items():
        if amounts.get(name) in changes:
            continue  # one change, not two: the amount says it
        if name in ("smoke", "alco", "active"):
            before, after = YES_NO[before], YES_NO[after]
        else:  # show 92.0 as 92; an amount missing in an old record shows as "not recorded"
            before, after = ("not recorded" if v is None else int(v) if float(v).is_integer() else v
                             for v in (before, after))
        lines.append(f"- {AMOUNT_LABELS.get(name) or FEATURE_LABELS[name]}: {before} -> {after}")
    return "\n".join(lines)


def _model_effects(changes, lang="en"):
    """What the model does with each change: (used, ignored), as sentences (UC-500).

    ignored is also shown in the ready-made text, so it follows lang. used is only for the prompt.

    Exercise and alcohol are Yes/No for the model (CHANGES.md #24), so many changed amounts cannot move the
    estimate. When an amount does switch its Yes/No value, that field is in changes too.
    """
    from app.services.ml_service import MAX_CIGARETTES
    used, ignored = [], []
    if "active" in changes:
        reached = "now reaches" if changes["active"][1] else "no longer reaches"
        used.append(f"Exercise {reached} the 150 minutes a week that the model checks for.")
    elif "activity_minutes" in changes:
        side = "at or above" if changes["activity_minutes"][1] >= 150 else "below"
        sisi = "mencapai" if changes["activity_minutes"][1] >= 150 else "tidak mencapai"
        ignored.append("Perubahan senaman tidak mengubah anggaran kerana model hanya menyemak sama ada anda mencapai "
                       f"150 minit seminggu, dan kedua-dua jumlah {sisi} tahap itu." if lang == "ms" else
                       "The exercise change had no effect on the estimate, because the model only checks whether you "
                       f"reach 150 minutes a week, and both amounts are {side} that.")
    if "alco" in changes:
        used.append("The model only checks whether you drink alcohol or not, and this changed from "
                    f"{YES_NO[changes['alco'][0]]} to {YES_NO[changes['alco'][1]]}.")
    elif "drinks_per_week" in changes:
        ignored.append("Perubahan alkohol tidak mengubah anggaran kerana model hanya menyemak sama ada anda minum "
                       "atau tidak, bukan jumlahnya." if lang == "ms" else
                       "The alcohol change had no effect on the estimate, because the model only checks whether you "
                       "drink or not, not how much.")
    cigarettes = changes.get("cigarettes_per_day")
    if cigarettes and cigarettes[0] is not None and min(cigarettes) >= MAX_CIGARETTES:
        ignored.append(f"Perubahan merokok tidak mengubah anggaran kerana {MAX_CIGARETTES} batang rokok atau lebih "
                       "sehari dikira sama." if lang == "ms" else
                       f"The smoking change had no effect on the estimate, because {MAX_CIGARETTES} or more cigarettes "
                       "a day count the same.")
    elif cigarettes or "smoke" in changes:
        used.append("The smoking change was used in the estimate.")
    if "weight" in changes:
        used.append("The weight change was used in the estimate, also through BMI.")
    return used, ignored


def simulation_narrative(original, simulated, changes, points, lang="en"):
    """Explain how a What-If lifestyle change affects the predicted risk (UC-500 step 9).

    original/simulated: {"risk_score", "risk_category"}; changes: {field: (before, after)};
    points: the exact difference in percentage points, as shown on the page. Returns (text, source).
    """
    before = f"{original['risk_category']} ({_percent(original['risk_score'])}%)"
    after = f"{simulated['risk_category']} ({_percent(simulated['risk_score'])}%)"
    if points:
        difference = f"The model's estimate is {abs(points)} percentage points {'lower' if points < 0 else 'higher'}."
    elif original["risk_score"] == simulated["risk_score"]:
        difference = "The model's estimate stays the same."
    else:
        difference = "The model's estimate changes by less than 0.1 percentage points."
    used, ignored = _model_effects(changes, lang)
    if used and original["risk_score"] == simulated["risk_score"]:
        if lang == "ms":
            ignored.append("Model telah menyemak perubahan lain, tetapi nilai ini tidak mengubah anggaran."
                           if ignored else "Model telah menyemak perubahan ini, tetapi nilai ini tidak mengubah anggaran.")
        else:
            ignored.append("The model did check the other changes, but for these values they made no difference to the estimate."
                           if ignored else "The model did check this, but for these values it made no difference to the estimate.")
    system = ("You are a health assistant that explains what a risk model did in a what-if simulation, "
              "for a general audience. " + RISK_MEANING + SAFETY_RULES + LANGUAGE_RULES[lang])
    prompt = (
        f"Risk before the change: {before}\n"
        f"Risk after the simulated change: {after}\n"
        f"Exact difference: {difference} The two percentages above are rounded down, so they can look equal or "
        "further apart. The exact difference is the correct one.\n"
        f"Lifestyle changes simulated:\n{_describe_changes(changes)}\n"
        "What the model did with them:\n" + "\n".join(f"- {line}" for line in used + ignored) + "\n"
        "Write 60-110 words of plain text in simple language, in this order:\n"
        "1. One sentence with the result, using the exact difference. Name the risk category once if it did not change.\n"
        "2. What the model did with each change, using only the facts above. If a change had no effect, say so and "
        "say why. "
        + ("Do not say or guess which change mattered most, because that was not measured. " if len(used) > 1 else "")
        + "Do not give medical reasons for the difference.\n"
        f"3. One sentence that starts with \"{'Di luar anggaran ini,' if lang == 'ms' else 'Separately from this estimate,'}\" about the general health value of the "
        "healthy habits involved. Never say this benefit is part of the simulated result, and never praise a change "
        "to a less healthy habit.\n"
        "4. Say that this is a simulation, not a guarantee.\n"
        "5. Recommend talking to a healthcare professional.\n"
        "If a healthier change made the estimate higher, or a less healthy one made it lower, say this is a pattern in "
        "the model's data and not health advice. Do not mention any time period for the risk."
    )
    fallback = (f"Your simulated risk is {after}, compared with {before} before the change. {difference} "
                + "".join(f"{line} " for line in ignored) + "This is a simulation only. " + DISCLAIMER)
    if lang == "ms":
        before = f"{CATEGORIES_MS[original['risk_category']]} ({_percent(original['risk_score'])}%)"
        after = f"{CATEGORIES_MS[simulated['risk_category']]} ({_percent(simulated['risk_score'])}%)"
        if points:
            difference = (f"Anggaran model {abs(points)} mata peratusan lebih {'rendah' if points < 0 else 'tinggi'}.")
        elif original["risk_score"] == simulated["risk_score"]:
            difference = "Anggaran model tidak berubah."
        else:
            difference = "Anggaran model berubah kurang daripada 0.1 mata peratusan."
        fallback = (f"Risiko simulasi anda ialah {after}, berbanding {before} sebelum perubahan. {difference} "
                    + "".join(f"{line} " for line in ignored) + "Ini hanya simulasi. " + DISCLAIMER_MS)
    try:
        text = chat(system, [{"role": "user", "content": prompt}], max_tokens=SHORT_REPLY[lang])
    except LLMUnavailable:
        return fallback, "fallback"
    if not is_safe(text):
        log_event("LLM_UNSAFE", "simulation narrative replaced by fallback")
        return fallback, "fallback"
    return text, "llm"


# ---- Calendar health action plan (UC-1000, CHANGES.md #25) ----

PLAN_BLOCKS = ("morning", "afternoon", "evening")
PLAN_TASK_TYPES = ("meal", "workout", "hydration", "sleep", "habit")

WEEK_FORMAT = (
    'Reply with JSON only, no other text, in exactly this shape:\n'
    '{"theme": "short theme for the week", "days": [{"day": 1, "title": "short focus for the day", '
    '"morning": [TASK, ...], "afternoon": [TASK, ...], "evening": [TASK, ...]}, ...]}\n'
    'where TASK is {"type": "meal" | "workout" | "hydration" | "sleep" | "habit", '
    '"task": "what to do, with exact amounts or times", "steps": ["checklist step", ...]}.'
)


def _valid_task(task):
    return (isinstance(task, dict) and task.get("type") in PLAN_TASK_TYPES
            and isinstance(task.get("task"), str) and task["task"].strip()
            and isinstance(task.get("steps"), list) and 1 <= len(task["steps"]) <= 8
            and all(isinstance(step, str) and step.strip() for step in task["steps"]))


def parse_week(text, days_in_week):
    """Check the LLM's JSON week. Returns {"theme", "days"} or raises LLMUnavailable."""
    text = text.strip()
    if text.startswith("```"):  # some models wrap JSON in a code fence
        text = text.strip("`").removeprefix("json").strip()
    try:
        week = json.loads(text)
        # Days come flat ({"morning": [...], ...}); older replies used a "blocks" object (same check).
        days = [{**day, "blocks": day.get("blocks") or {b: day.get(b) for b in PLAN_BLOCKS}}
                if isinstance(day, dict) else day for day in week["days"]]
        valid = (isinstance(week.get("theme"), str) and isinstance(days, list) and len(days) == days_in_week
                 and all(isinstance(day, dict) and isinstance(day.get("title"), str)
                         and isinstance(day.get("blocks"), dict)
                         and all(isinstance(day["blocks"].get(block), list) and day["blocks"][block]
                                 and all(_valid_task(task) for task in day["blocks"][block])
                                 for block in PLAN_BLOCKS)
                         for day in days))
    except (ValueError, KeyError, TypeError, AttributeError):
        valid = False
    if not valid:
        log_event("LLM_BAD_PLAN", "calendar plan reply had the wrong shape")
        raise LLMUnavailable("bad plan shape")
    return {"theme": week["theme"],
            "days": [{"title": day["title"], "blocks": {b: day["blocks"][b] for b in PLAN_BLOCKS}} for day in days]}


def health_week(category, risk_score, top, lifestyle, week, total_weeks, days_in_week, previous_themes=(), lang="en",
                estimated=()):
    """One week of the day-by-day calendar plan (UC-1000 steps 3-5).

    lifestyle: smoke, alco, active, weight, bmi and the amounts (may be None). estimated: inputs the user did not
    know, so the plan does not treat them as readings (CHANGES.md #96). Returns {"theme", "days"}.
    Raises LLMUnavailable if the LLM fails, the reply has the wrong shape, or any text is unsafe.
    There is no fallback plan (UC-1000 E1 shows a message instead).
    """
    system = ("You are a health coach who writes practical, encouraging day-by-day lifestyle plans for "
              "people with no medical training. " + RISK_MEANING + SAFETY_RULES + LANGUAGE_RULES[lang])
    profile = "\n".join([*_lifestyle_lines(lifestyle),
                         f"- Weight: {lifestyle['weight']} kg, BMI: {lifestyle['bmi']}"])
    progress = (f"Earlier weeks: {'; '.join(previous_themes)}. Make this week slightly more challenging "
                "and build on them.\n" if previous_themes else "")
    caution = ("Because the risk is High, keep workouts light (e.g. easy walking) and include a reminder to see a "
               "doctor before starting a new exercise programme.\n" if category == "High" else "")
    unknown = ""
    if estimated:
        unknown = (_estimated_rule(estimated) + "Do not base a task on them as if they were a known problem or known to be "
                   "fine; general healthy habits are still welcome. "
                   + ("On one day of this week, include one habit task to get them checked at a clinic or pharmacy."
                      if week == 1 else "") + "\n")
    prompt = (
        f"Predicted cardiovascular risk: {category} ({_percent(risk_score)}%)\n"
        + (f"Top contributing factors (from SHAP):\n{_factor_lines([_in_words(item) for item in top], estimated)}\n" if top else "")
        + unknown
        + f"Current lifestyle:\n{profile}\n"
        + f"Write week {week} of {total_weeks} of a health action plan: {days_in_week} days, numbered from 1.\n"
        + progress + caution
        + "For every day give morning, afternoon and evening blocks. Across each day include meal, workout, "
          "hydration and sleep tasks (and habit tasks for smoking or alcohol if relevant). Every task must be "
          "concrete with exact amounts, durations or times (e.g. '250 ml water', '15-minute brisk walk', "
          "'in bed by 22:30'), and its steps are a checklist the user can follow without guessing. "
          "Use foods commonly eaten in Malaysia, with healthier options. Focus on the factors above. "
          "Do not write amounts in mg; use grams, teaspoons, glasses or plain words "
          "(e.g. 'less than 1 teaspoon of salt a day'). Give at least one task in every block.\n"
        + WEEK_FORMAT
        + (" Keep the JSON keys and the type values in English; write only theme, title, task and steps in Bahasa Melayu."
           if lang == "ms" else "")
    )
    text = chat(system, [{"role": "user", "content": prompt}],
                long_reply=True)
    week_data = parse_week(text, days_in_week)
    if not is_safe(json.dumps(week_data, ensure_ascii=False)):  # as written, so an unusual space cannot hide a dose
        log_event("LLM_UNSAFE", "health plan rejected")
        raise LLMUnavailable("unsafe plan")
    return week_data


def navigator_reply(messages, category=None, top=None, estimated=(), lang="en"):
    """Virtual Care Navigator answer (UC-700). messages: cleaned chat ending with the user's question.

    The user's latest risk result is added to the system prompt so answers are personal.
    estimated: inputs the user did not know. Only those among the main factors are named, because the page
    promises that the assistant sees nothing else.
    Raises LLMUnavailable if the LLM fails or the reply is unsafe.
    """
    system = ("You are CardioXplain's Virtual Care Navigator. You answer questions about "
              "cardiovascular health, risk factors, healthy lifestyle, and when to seek medical "
              "help, in simple language for people with no medical training. Keep answers under "
              "150 words. If a question is not about health, politely say you can only help with "
              "heart health topics. If the user describes chest pain or other emergency symptoms, say this "
              "tool cannot help with emergencies and tell them to call 999 immediately. " + RISK_MEANING + SAFETY_RULES)
    if category:
        system += f"\nThe user's latest risk category is {category}."
        if top:
            system += f" Main factors in their result:\n{_factor_lines([_in_words(item) for item in top], estimated)}"
            assumed = [item["feature"] for item in top if item["feature"] in estimated]
            if assumed:
                system += ("\n" + _estimated_rule(assumed) + "Suggest getting them measured. "
                           "The other values above were entered by the user.")
            else:
                system += "\nThe values above were entered by the user."
    # Last, so it also holds when earlier messages are in the other language.
    system += MALAY_RULE if lang == "ms" else "\nLanguage: always reply in English."
    text = chat(system, messages, max_tokens=SHORT_REPLY[lang])
    if not is_safe(text):
        log_event("LLM_UNSAFE", "navigator reply blocked")
        raise LLMUnavailable("unsafe reply")
    return text


# ---- Saved texts in the other language (CHANGES.md #93) ----

NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _same_numbers(original, translated):
    """A translation may never change a score, an amount or a time."""
    return sorted(NUMBER.findall(original)) == sorted(NUMBER.findall(translated))


def _translator(lang):
    return ("You translate health education texts for patients. Keep the exact meaning: add nothing, leave nothing out, "
            "and make no advice stronger or weaker. Keep every number as the same digits and keep **bold** marks."
            + (MALAY_RULE if lang == "ms" else "\nLanguage: write simple, natural English."))


def translate_text(text, lang):
    """One saved explanation in the other language. Raises LLMUnavailable if it fails or changes a number."""
    translated = chat(_translator(lang) + "\nReply with the translation only.",
                      [{"role": "user", "content": text}], max_tokens=SHORT_REPLY["ms"])
    if not is_safe(translated) or not _same_numbers(text, translated):
        log_event("LLM_UNSAFE", "translation rejected")
        raise LLMUnavailable("bad translation")
    return translated


def translate_week(week, lang):
    """One saved plan week in the other language: same days, tasks and order, so the user's ticks still fit.

    A sentence that comes back missing or with another number keeps its original wording.
    """
    tasks = [task for day in week["days"] for block in PLAN_BLOCKS for task in day["blocks"][block]]
    texts = [week["theme"], *(day["title"] for day in week["days"]),
             *(text for task in tasks for text in (task["task"], *task["steps"]))]
    numbered = {str(i): text for i, text in enumerate(dict.fromkeys(texts))}  # each different sentence once
    reply = chat(_translator(lang) + "\nThe user sends a JSON object. Reply with JSON only: the same keys, with each "
                 "value translated.", [{"role": "user", "content": json.dumps(numbered, ensure_ascii=False)}], long_reply=True)
    try:
        translated = json.loads(reply)
        if not isinstance(translated, dict):
            raise ValueError("not an object")
    except ValueError as error:
        log_event("LLM_BAD_PLAN", "plan translation had the wrong shape")
        raise LLMUnavailable("bad translation shape") from error
    if not is_safe(json.dumps(translated, ensure_ascii=False)):
        log_event("LLM_UNSAFE", "plan translation rejected")
        raise LLMUnavailable("unsafe translation")
    words = {text: translated[key].strip() for key, text in numbered.items()
             if isinstance(translated.get(key), str) and translated[key].strip() and _same_numbers(text, translated[key])}
    if len(words) < len(numbered) * 0.9:
        log_event("LLM_BAD_PLAN", "plan translation was incomplete")
        raise LLMUnavailable("incomplete translation")

    def say(text):
        return words.get(text, text)
    return {"theme": say(week["theme"]), "days": [
        {"title": say(day["title"]), "blocks": {block: [
            {**task, "task": say(task["task"]), "steps": [say(step) for step in task["steps"]]}
            for task in day["blocks"][block]] for block in PLAN_BLOCKS}} for day in week["days"]]}
