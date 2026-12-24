"""UC-600 View Prediction History (Table 3.22). Read-only."""
from flask import Blueprint, g, jsonify

from app import db
from app.auth import login_required
from app.models import Prediction
from app.services.llm_service import DISCLAIMER, LLMUnavailable, translate_text
from app.validation import reply_language
from ml.features import risk_percent

history_bp = Blueprint("history", __name__)


def _summary(p):
    return {"prediction_id": p.prediction_id, "prediction_date": p.prediction_date.isoformat(),
            "risk_score": p.risk_score, "risk_percent": risk_percent(p.risk_score),
            "risk_category": p.risk_category}


def _texts(narrative):
    """The explanation in every language it is saved in. Records from before CHANGES.md #93 are English."""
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


def _own(prediction_id):
    # Someone else's record looks exactly like a missing one, so ids cannot be probed.
    return Prediction.query.filter_by(prediction_id=prediction_id, user_id=g.user.user_id).first()


@history_bp.get("")
@login_required("general_user")
def list_history():
    predictions = (Prediction.query.filter_by(user_id=g.user.user_id)
                   .order_by(Prediction.prediction_date.desc(), Prediction.prediction_id.desc()).all())
    if not predictions:
        return jsonify(predictions=[], message="No prediction history found. Please complete a Risk Assessment.")
    return jsonify(predictions=[_summary(p) for p in predictions])


@history_bp.get("/<int:prediction_id>")
@login_required("general_user")
def history_detail(prediction_id):
    p = _own(prediction_id)
    if p is None:
        return jsonify(error="Prediction not found."), 404
    return jsonify(prediction_to_dict(p))


@history_bp.post("/<int:prediction_id>/translate")
@login_required("general_user")
def translate_narrative(prediction_id):
    """The saved explanation in the user's language. Translated once, then kept beside the original."""
    p = _own(prediction_id)
    if p is None or p.narrative is None:
        return jsonify(error="Prediction not found."), 404
    lang, texts = reply_language(), _texts(p.narrative)
    if lang not in texts:
        try:
            p.narrative.texts = {**texts, lang: translate_text(p.narrative.narrative_text, lang)}
        except LLMUnavailable:
            db.session.commit()  # keep the LLM_CALL log
            return jsonify(error="The translation is currently unavailable. Please try again later."), 503
        db.session.commit()
    return jsonify(narrative=_narrative(p.narrative, lang))
