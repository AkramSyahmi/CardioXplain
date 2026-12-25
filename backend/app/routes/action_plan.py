"""UC-1000 View Personalised Health Action Plan (Table 3.26), as a day-by-day calendar (CHANGES.md #25).

The calendar is stored as JSON text in health_plans.plan_text:
{"format": "calendar", "length": 7 | 30, "start_date": "YYYY-MM-DD", "lifestyle": {...},
 "weeks": [{"week": 1, "theme": "...", "days": [{"day": 1, "date": "YYYY-MM-DD", "title": "...",
                                                  "blocks": {"morning": [...], "afternoon": [...], "evening": [...]}}]}]}
A 30-day plan is built one week at a time (POST /next-week); its last week has 2 days.
Each week has the language it was written in (CHANGES.md #93; none = English). Translated weeks are kept in
health_plans.translations, so the original and its order never change and the user's ticks still fit.
"""
import json
import math
from datetime import date, timedelta

from flask import Blueprint, g, jsonify
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from app import db
from app.auth import login_required
from app.models import HealthPlan, latest_prediction, log_event
from app.routes.simulation import CHANGEABLE, NO_ASSESSMENT
from app.services.llm_service import DISCLAIMER, LLMUnavailable, UnsafeReply, health_week, translate_week
from app.validation import amount_record_conflict, assessment_problems, read_json, reply_language

action_plan_bp = Blueprint("action_plan", __name__)

UNSAFE = "The new plan did not pass our safety check, so it was not saved. Please try again."
UNAVAILABLE = "Health Action Plan is currently unavailable. Please try again later."
NO_PLAN = "No health action plan yet."
LENGTHS = (7, 30)
LIFESTYLE_KEYS = ("smoke", "alco", "active", "weight", "bmi", "cigarettes_per_day", "drinks_per_week", "activity_minutes")


def _calendar_of(plan):
    """The stored calendar, or None for an old plain-text plan."""
    try:
        data = json.loads(plan.plan_text)
    except ValueError:
        return None
    return data if isinstance(data, dict) and data.get("format") == "calendar" else None


def _in_language(week, translations, lang):
    """The week in lang when it is saved in it, else as it was written. Its "language" says which one it is."""
    written = week.get("language", "en")
    translated = translations.get(lang, {}).get(str(week["week"]))
    if written == lang or not translated:
        return {**week, "language": written}
    days = [{**day, **words} for day, words in zip(week["days"], translated["days"])]
    return {**week, "theme": translated["theme"], "days": days, "language": lang}


def _plan_dict(plan):
    calendar = _calendar_of(plan)
    if calendar:
        calendar["weeks"] = [_in_language(week, plan.translations or {}, reply_language()) for week in calendar["weeks"]]
    # The stored text is only for old plans without a calendar. With one it would send the whole plan twice.
    return {"plan_text": None if calendar else plan.plan_text, "calendar": calendar,
            "generated_at": plan.generated_at.isoformat(), "prediction_id": plan.prediction_id}


def _add_week(prediction, calendar):
    """Ask the LLM for the next week and append it with day numbers and real dates."""
    done = sum(len(week["days"]) for week in calendar["weeks"])
    days_in_week = min(7, calendar["length"] - done)
    week_number = len(calendar["weeks"]) + 1
    top = (prediction.shap.all_shap_values if prediction.shap else [])[:3]
    values = prediction.inputs
    week = health_week(prediction.risk_category, prediction.risk_score, top, calendar["lifestyle"],
                       week_number, math.ceil(calendar["length"] / 7), days_in_week,
                       [w["theme"] for w in calendar["weeks"]], reply_language(), prediction.estimated_fields or [], values.age,
                       None if {"ap_hi", "ap_lo"} & set(prediction.estimated_fields or []) else (values.ap_hi, values.ap_lo))
    start = date.fromisoformat(calendar["start_date"])
    for offset, day in enumerate(week["days"]):
        number = done + offset + 1
        day.update(day=number, date=(start + timedelta(days=number - 1)).isoformat())
    calendar["weeks"].append({"week": week_number, "theme": week["theme"], "days": week["days"],
                              "language": reply_language()})


def _unavailable(prediction, error):
    db.session.commit()  # keep the LLM_CALL log
    return jsonify(error=UNSAFE if isinstance(error, UnsafeReply) else UNAVAILABLE, risk_score=prediction.risk_score,
                   risk_category=prediction.risk_category), 503


@action_plan_bp.get("")
@login_required("general_user")
def get_plan():
    prediction = latest_prediction(g.user.user_id)
    if prediction is None:
        return jsonify(error=NO_ASSESSMENT), 404
    if prediction.health_plan is None:
        return jsonify(error=NO_PLAN), 404
    return jsonify(plan=_plan_dict(prediction.health_plan), disclaimer=DISCLAIMER)


@action_plan_bp.post("")
@login_required("general_user", ai=True)
def create_plan():
    prediction = latest_prediction(g.user.user_id)
    if prediction is None:
        return jsonify(error=NO_ASSESSMENT), 404

    data = read_json() or {}
    length = data.get("length", 7)
    if length not in LENGTHS or isinstance(length, bool):
        return jsonify(error="Please choose a 7-day or 30-day plan."), 400
    # A1: lifestyle values from the What-If simulator replace the assessment values.
    changes = data.get("lifestyle") or {}
    if not isinstance(changes, dict) or set(changes) - set(CHANGEABLE):
        return jsonify(error="Only physical activity, smoking, alcohol and weight can be changed in the simulator."), 400
    if conflict := amount_record_conflict(changes, prediction.inputs.to_dict()):
        return jsonify(error=conflict), 400
    values, fields = assessment_problems({**prediction.inputs.to_dict(), **changes})
    if fields:
        return jsonify(error="Please correct the highlighted fields.", fields=fields), 400

    calendar = {"format": "calendar", "length": length, "start_date": date.today().isoformat(),
                "lifestyle": {name: values[name] for name in LIFESTYLE_KEYS}, "weeks": []}
    try:
        _add_week(prediction, calendar)
    except LLMUnavailable as error:
        return _unavailable(prediction, error)
    text = json.dumps(calendar)

    # One plan per prediction (ERD): generating again replaces the old plan.
    plan = prediction.health_plan
    if plan is None:
        plan = HealthPlan(prediction_id=prediction.prediction_id, plan_text=text)
        db.session.add(plan)
    else:
        plan.plan_text = text
        plan.translations = None
        plan.generated_at = func.now()
    log_event("HEALTH_PLAN", f"prediction_id={prediction.prediction_id} length={length}", user_id=g.user.user_id)
    try:
        db.session.commit()
    except IntegrityError:  # another request saved a plan at the same moment: replace it instead
        db.session.rollback()
        plan = HealthPlan.query.filter_by(prediction_id=prediction.prediction_id).one()
        plan.plan_text = text
        plan.translations = None
        plan.generated_at = func.now()
        log_event("HEALTH_PLAN", f"prediction_id={prediction.prediction_id} length={length}", user_id=g.user.user_id)
        db.session.commit()
    db.session.refresh(plan)
    return jsonify(plan=_plan_dict(plan), disclaimer=DISCLAIMER), 201


@action_plan_bp.post("/next-week")
@login_required("general_user", ai=True)
def next_week():
    """Add the next week to a 30-day plan (built week by week so each LLM reply stays short)."""
    prediction = latest_prediction(g.user.user_id)
    if prediction is None:
        return jsonify(error=NO_ASSESSMENT), 404
    plan = prediction.health_plan
    calendar = _calendar_of(plan) if plan else None
    if calendar is None:
        return jsonify(error=NO_PLAN), 404
    if calendar["length"] != 30:
        return jsonify(error="This is a 7-day plan. Create a 30-day plan to continue week by week."), 400
    if sum(len(week["days"]) for week in calendar["weeks"]) >= calendar["length"]:
        return jsonify(error="Your 30-day plan is complete."), 400

    original_text = plan.plan_text
    try:
        _add_week(prediction, calendar)
    except LLMUnavailable as error:
        return _unavailable(prediction, error)
    # Another tab may have replaced or extended the plan during the LLM wait: read it again with a
    # row lock and only save if it is unchanged, so neither request's work is silently overwritten.
    plan = (HealthPlan.query.filter_by(plan_id=plan.plan_id)
            .with_for_update().populate_existing().one())
    if plan.plan_text != original_text:
        db.session.rollback()
        return jsonify(error="Your plan was changed in another tab. Please reload the page."), 409
    plan.plan_text = json.dumps(calendar)
    log_event("HEALTH_PLAN", f"prediction_id={prediction.prediction_id} week={len(calendar['weeks'])}",
              user_id=g.user.user_id)
    db.session.commit()
    db.session.refresh(plan)
    return jsonify(plan=_plan_dict(plan), disclaimer=DISCLAIMER), 201


@action_plan_bp.post("/translate")
@login_required("general_user", ai=True)
def translate_plan_week():
    """One saved week in the user's language (body: {"week": n}). Translated once, then kept."""
    prediction = latest_prediction(g.user.user_id)
    plan = prediction.health_plan if prediction else None
    calendar = _calendar_of(plan) if plan else None
    number = (read_json() or {}).get("week")
    week = next((w for w in calendar["weeks"] if w["week"] == number), None) if calendar else None
    if week is None:
        return jsonify(error=NO_PLAN), 404
    lang = reply_language()
    if _in_language(week, plan.translations or {}, lang)["language"] != lang:
        plan_id = plan.plan_id
        try:
            translated = translate_week(week, lang)
        except LLMUnavailable:
            db.session.commit()  # keep the LLM_CALL log
            return jsonify(error="The translation is currently unavailable. Please try again later."), 503
        # Read again with a row lock: another week may have been translated, or the plan replaced, during the wait.
        plan = HealthPlan.query.filter_by(plan_id=plan_id).with_for_update().populate_existing().one()
        current = _calendar_of(plan)
        if current is None or week not in current["weeks"]:
            db.session.rollback()
            return jsonify(error="Your plan was changed in another tab. Please reload the page."), 409
        saved = plan.translations or {}
        plan.translations = {**saved, lang: {**saved.get(lang, {}), str(number): translated}}
        db.session.commit()
    return jsonify(plan=_plan_dict(plan), disclaimer=DISCLAIMER)
