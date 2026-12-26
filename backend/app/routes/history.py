"""UC-600 View Prediction History (Table 3.22). Read-only."""
from flask import Blueprint, g, jsonify
from sqlalchemy.orm import joinedload

from app import db
from app.auth import login_required
from app.models import HealthPlan, Prediction, from_older_model, latest_prediction
from app.services.llm_service import DISCLAIMER, LLMUnavailable, fallback_narrative, is_forecast, translate_text
from app.validation import reply_language
from ml.features import risk_percent

history_bp = Blueprint("history", __name__)


def _summary(p):
    # plan_generated_at: None = no health plan. With the id it is also the key of the ticks in the browser.
    return {"prediction_id": p.prediction_id, "prediction_date": p.prediction_date.isoformat(),
            "risk_score": p.risk_score, "risk_percent": risk_percent(p.risk_score),
            "risk_category": p.risk_category, "older_model": from_older_model(p),
            "plan_generated_at": p.health_plan.generated_at.isoformat() if p.health_plan else None}


def _texts(narrative):
    """The explanation in every language it is saved in. Records from before CHANGES.md #93 are English.

    Some old explanations call the result a future risk, which the model does not estimate. The ready-made text is
    shown instead; the saved record does not change (CHANGES.md #96).
    """
    if is_forecast(narrative.narrative_text):
        p = narrative.prediction
        top = p.shap.all_shap_values if p.shap else []
        return {lang: fallback_narrative(p.risk_score, p.risk_category, top, p.estimated_fields or [], lang)
                for lang in ("en", "ms")}
    return narrative.texts or {"en": narrative.narrative_text}


def _narrative(narrative, lang):
    """In the asked language when it is saved, else in the language it was written in. "language" says which."""
    texts = _texts(narrative)
    shown = lang if lang in texts else next(iter(texts))
    return {"text": texts[shown], "language": shown}


def prediction_to_dict(p):
    """Full stored result, in the same shape as the POST /api/predict response."""
    return {**_summary(p),
            "inputs": p.inputs.to_dict(),
            "estimated_fields": p.estimated_fields or [],
            "shap": p.shap.all_shap_values if p.shap else None,
            "narrative": _narrative(p.narrative, reply_language()) if p.narrative else None,
            "disclaimer": DISCLAIMER}


def is_latest(p):
    """Only the plan of the latest result can change. Every older one is read-only (CHANGES.md #122)."""
    return latest_prediction(p.user_id).prediction_id == p.prediction_id


def own_prediction(prediction_id):
    # Someone else's record looks exactly like a missing one, so ids cannot be probed.
    return Prediction.query.filter_by(prediction_id=prediction_id, user_id=g.user.user_id).first()


@history_bp.get("")
@login_required("general_user")
def list_history():
    # The SHAP rows come in the same query: _summary needs them, and one query per result was slow for long histories.
    # Of the plans only the date: their text can be 80 KB each.
    predictions = (Prediction.query.filter_by(user_id=g.user.user_id)
                   .options(joinedload(Prediction.shap), joinedload(Prediction.health_plan).load_only(HealthPlan.generated_at))
                   .order_by(Prediction.prediction_date.desc(), Prediction.prediction_id.desc()).all())
    if not predictions:
        return jsonify(predictions=[], message="No prediction history found. Please complete a Risk Assessment.")
    return jsonify(predictions=[_summary(p) for p in predictions])


@history_bp.get("/<int:prediction_id>")
@login_required("general_user")
def history_detail(prediction_id):
    p = own_prediction(prediction_id)
    if p is None:
        return jsonify(error="Prediction not found."), 404
    return jsonify(is_latest=is_latest(p), **prediction_to_dict(p))


@history_bp.post("/<int:prediction_id>/translate")
@login_required("general_user", ai=True)
def translate_narrative(prediction_id):
    """The saved explanation in the user's language. Translated once, then kept beside the original."""
    p = own_prediction(prediction_id)
    if p is None or p.narrative is None:
        return jsonify(error="Prediction not found."), 404
    lang, texts = reply_language(), _texts(p.narrative)
    if lang not in texts:
        try:
            p.narrative.texts = {**texts, lang: translate_text(p.narrative.narrative_text, lang, p.risk_category)}
        except LLMUnavailable:
            db.session.commit()  # keep the LLM_CALL log
            return jsonify(error="The translation is currently unavailable. Please try again later."), 503
        db.session.commit()
    return jsonify(narrative=_narrative(p.narrative, lang))
