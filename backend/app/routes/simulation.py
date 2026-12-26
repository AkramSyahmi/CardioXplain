"""UC-500 Simulate Lifestyle Changes (What-If simulator, Table 3.21)."""
from flask import Blueprint, current_app, g, jsonify

from app import db
from app.auth import login_required
from app.models import from_older_model, latest_prediction, log_event
from app.routes.predict import SHAP_ERROR
from app.services.llm_service import DISCLAIMER, possible_focus, simulation_narrative, unchanged_reasons
from app.services.ml_service import predict_probability
from app.services.shap_service import explain
from app.validation import amount_record_conflict, assessment_problems, read_json, reply_language
from ml.features import risk_category, risk_percent, shown_percent

simulation_bp = Blueprint("simulation", __name__)

NO_ASSESSMENT = "Please complete a Risk Assessment first."
# UC-500 rule: only lifestyle values change; BMI changes through weight. Clinical values stay fixed.
CHANGEABLE = ("smoke", "alco", "active", "weight", "cigarettes_per_day", "drinks_per_week", "activity_minutes")


# The change in each habit that is healthier. Weight is left out: what is better depends on the person.
HEALTHIER = {"smoking": (("smoke", "cigarettes_per_day"), -1), "alcohol": (("alco", "drinks_per_week"), -1),
             "exercise": (("active", "activity_minutes"), 1)}


def focus_for(prediction, names):
    """The names that fit the saved assessment, in a fixed order (CHANGES.md #114)."""
    values = prediction.inputs
    return [name for name in possible_focus(prediction.risk_category, values.to_dict(), values.age, prediction.measured_pressure())
            if name in names]


def _score(risk_score):
    return {"risk_score": risk_score, "risk_percent": risk_percent(risk_score), "shown_percent": shown_percent(risk_score),
            "risk_category": risk_category(risk_score)}


@simulation_bp.get("")
@login_required("general_user")
def prefill():
    prediction = latest_prediction(g.user.user_id)
    if prediction is None:
        return jsonify(error=NO_ASSESSMENT), 404
    return jsonify(inputs=prediction.inputs.to_dict(), estimated_fields=prediction.estimated_fields or [],
                   prediction_date=prediction.prediction_date.isoformat())


@simulation_bp.post("")
@login_required("general_user", ai=True)
def simulate():
    prediction = latest_prediction(g.user.user_id)
    if prediction is None:
        return jsonify(error=NO_ASSESSMENT), 404

    changes = read_json() or {}
    if not changes:
        return jsonify(error="Please change at least one lifestyle value."), 400
    if set(changes) - set(CHANGEABLE):
        return jsonify(error="Only physical activity, smoking, alcohol and weight can be changed in the simulator."), 400

    original_inputs = prediction.inputs.to_dict()
    if conflict := amount_record_conflict(changes, original_inputs):
        return jsonify(error=conflict), 400
    values, fields = assessment_problems({**original_inputs, **changes})
    if fields:
        return jsonify(error="Please correct the highlighted fields.", fields=fields), 400

    simulated_score = round(predict_probability(values), 4)
    # "Before" is recalculated the same way as "after", so an assessment saved before the smoking
    # adjustment (CHANGES.md #29) is not compared with a differently calculated score.
    original_score = round(predict_probability(original_inputs), 4)
    original = _score(original_score)
    simulated = {**_score(simulated_score), "inputs": values}
    try:
        simulated["shap"] = explain(values)
    except Exception:  # same as UC-300 E1: still show the simulated score
        current_app.logger.exception("SHAP calculation failed")
        simulated["shap"], simulated["shap_error"] = None, SHAP_ERROR
    changed = {name: (original_inputs[name], values[name])
               for name in CHANGEABLE if values[name] != original_inputs[name]}
    # The difference of the two shown numbers, so 95.6% and 91.9% always read as 3.7 (CHANGES.md #116).
    points = round(simulated["shown_percent"] - original["shown_percent"], 1)
    lang = reply_language()
    narrative, source = simulation_narrative(original, simulated, changed, points, lang, prediction.estimated_fields or [])

    tried = [focus for focus, (names, better) in HEALTHIER.items()
             if any(changed[name][0] is not None and (changed[name][1] - changed[name][0]) * better > 0 for name in names if name in changed)]

    # Nothing is stored except the log (UC-500 post-condition).
    log_event("SIMULATE", f"prediction_id={prediction.prediction_id}", user_id=g.user.user_id)
    db.session.commit()
    return jsonify(original=original, simulated=simulated,
                   change_percent_points=points,
                   # Healthier habits only, without the values: what the user may choose as a focus for a health plan.
                   plan_focus=focus_for(prediction, tried),
                   # Set when the saved score was made before the smoking change, so the page can tell the two apart.
                   saved_percent=shown_percent(prediction.risk_score) if from_older_model(prediction) else None,
                   # unchanged_reasons: said beside an unchanged estimate, only about the changed values (CHANGES.md #117).
                   narrative={"text": narrative, "source": source, "language": lang,
                              "unchanged_reasons": unchanged_reasons(changed, lang) if original_score == simulated_score else []},
                   disclaimer=DISCLAIMER)
