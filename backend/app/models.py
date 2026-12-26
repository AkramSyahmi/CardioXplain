"""Database tables for CardioXplain (data dictionary, Tables 3.28 - 3.34)."""
from sqlalchemy import CheckConstraint, func
from sqlalchemy.dialects.mysql import MEDIUMTEXT

from app import db


class User(db.Model):
    __tablename__ = "users"

    user_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), nullable=False, unique=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.Enum("admin", "general_user", name="user_role"),
                     nullable=False, default="general_user")
    status = db.Column(db.Enum("active", "inactive", name="user_status"),
                       nullable=False, default="active")
    created_at = db.Column(db.DateTime, server_default=func.now())

    predictions = db.relationship("Prediction", back_populates="user")


class Prediction(db.Model):
    __tablename__ = "predictions"
    __table_args__ = (
        CheckConstraint("risk_score BETWEEN 0 AND 1", name="chk_risk_score"),
    )

    prediction_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=False)
    risk_score = db.Column(db.Float, nullable=False)
    risk_category = db.Column(db.Enum("Low", "Moderate", "High", name="risk_category"),
                              nullable=False)
    prediction_date = db.Column(db.DateTime, server_default=func.now())
    # Added in FYP2 (CHANGES.md #23): inputs the user did not know, filled with typical values.
    estimated_fields = db.Column(db.JSON, nullable=True)

    user = db.relationship("User", back_populates="predictions")
    inputs = db.relationship("PredictionInput", uselist=False, back_populates="prediction")
    shap = db.relationship("ShapExplanation", uselist=False, back_populates="prediction")
    narrative = db.relationship("LlmNarrative", uselist=False, back_populates="prediction")
    health_plan = db.relationship("HealthPlan", uselist=False, back_populates="prediction")

    def measured_pressure(self):
        """(systolic, diastolic), or None when the user did not know it."""
        if {"ap_hi", "ap_lo"} & set(self.estimated_fields or []):
            return None
        return self.inputs.ap_hi, self.inputs.ap_lo


class PredictionInput(db.Model):
    __tablename__ = "prediction_inputs"
    # Ranges follow Table 3.30. The backend validates first so users get clear messages;
    # these checks are a second layer if data is ever written another way.
    __table_args__ = (
        CheckConstraint("age BETWEEN 1 AND 120", name="chk_age"),
        CheckConstraint("height BETWEEN 50 AND 250", name="chk_height"),
        CheckConstraint("weight BETWEEN 20 AND 300", name="chk_weight"),
        CheckConstraint("ap_hi BETWEEN 60 AND 300", name="chk_ap_hi"),
        CheckConstraint("ap_lo BETWEEN 40 AND 200", name="chk_ap_lo"),
        CheckConstraint("cholesterol BETWEEN 1 AND 3", name="chk_cholesterol"),
        CheckConstraint("gluc BETWEEN 1 AND 3", name="chk_gluc"),
    )

    input_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    # unique=True enforces the one-to-one link in the ERD (Table 3.27).
    prediction_id = db.Column(db.Integer, db.ForeignKey("predictions.prediction_id"),
                              nullable=False, unique=True)
    age = db.Column(db.Integer, nullable=False)
    gender = db.Column(db.Enum("male", "female", name="gender"), nullable=False)
    height = db.Column(db.Float, nullable=False)
    weight = db.Column(db.Float, nullable=False)
    bmi = db.Column(db.Float, nullable=False)
    ap_hi = db.Column(db.Integer, nullable=False)
    ap_lo = db.Column(db.Integer, nullable=False)
    cholesterol = db.Column(db.Integer, nullable=False)
    gluc = db.Column(db.Integer, nullable=False)
    smoke = db.Column(db.Boolean, nullable=False)
    alco = db.Column(db.Boolean, nullable=False)
    active = db.Column(db.Boolean, nullable=False)
    # Added in FYP2 (CHANGES.md #24): lifestyle amounts behind the Yes/No values (empty for old records).
    cigarettes_per_day = db.Column(db.Integer, nullable=True)
    drinks_per_week = db.Column(db.Integer, nullable=True)
    activity_minutes = db.Column(db.Integer, nullable=True)

    prediction = db.relationship("Prediction", back_populates="inputs")

    def to_dict(self):
        """The 12 model inputs as plain values (yes/no fields as 0 or 1)."""
        return {"age": self.age, "gender": self.gender, "height": self.height, "weight": self.weight,
                "bmi": self.bmi, "ap_hi": self.ap_hi, "ap_lo": self.ap_lo,
                "cholesterol": self.cholesterol, "gluc": self.gluc,
                "smoke": int(self.smoke), "alco": int(self.alco), "active": int(self.active),
                "cigarettes_per_day": self.cigarettes_per_day, "drinks_per_week": self.drinks_per_week,
                "activity_minutes": self.activity_minutes}


class ShapExplanation(db.Model):
    __tablename__ = "shap_explanations"

    shap_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    prediction_id = db.Column(db.Integer, db.ForeignKey("predictions.prediction_id"),
                              nullable=False, unique=True)
    feature_1 = db.Column(db.String(100), nullable=False)
    shap_value_1 = db.Column(db.Float, nullable=False)
    feature_2 = db.Column(db.String(100), nullable=False)
    shap_value_2 = db.Column(db.Float, nullable=False)
    feature_3 = db.Column(db.String(100), nullable=False)
    shap_value_3 = db.Column(db.Float, nullable=False)
    # Added in FYP2 (CHANGES.md #7): every feature's SHAP value, so History can redraw the full chart.
    all_shap_values = db.Column(db.JSON, nullable=False)

    prediction = db.relationship("Prediction", back_populates="shap")


class LlmNarrative(db.Model):
    __tablename__ = "llm_narratives"

    narrative_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    prediction_id = db.Column(db.Integer, db.ForeignKey("predictions.prediction_id"),
                              nullable=False, unique=True)
    narrative_text = db.Column(db.Text, nullable=False)
    # Added in FYP2 (CHANGES.md #93): {"en": "...", "ms": "..."}. Empty for old records, which are English.
    texts = db.Column(db.JSON, nullable=True)
    generated_at = db.Column(db.DateTime, nullable=False, server_default=func.now())

    prediction = db.relationship("Prediction", back_populates="narrative")


class HealthPlan(db.Model):
    __tablename__ = "health_plans"

    plan_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    prediction_id = db.Column(db.Integer, db.ForeignKey("predictions.prediction_id"),
                              nullable=False, unique=True)
    # MEDIUMTEXT: a 30-day plan is about 80 KB and TEXT stops at 64 KB (CHANGES.md #102).
    plan_text = db.Column(MEDIUMTEXT, nullable=False)
    # Added in FYP2 (CHANGES.md #93): translated weeks, {"ms": {"1": {"theme": ..., "days": [...]}}}.
    translations = db.Column(db.JSON, nullable=True)
    generated_at = db.Column(db.DateTime, nullable=False, server_default=func.now())

    prediction = db.relationship("Prediction", back_populates="health_plan")


class SystemLog(db.Model):
    __tablename__ = "system_logs"

    log_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    # Nullable so system-level events can be logged without a user (Table 3.33).
    user_id = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=True)
    action = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, nullable=False, server_default=func.now())


class SecurityEvent(db.Model):
    """Sign-in, registration and AI attempts to count, and sessions that were signed out (app/security.py, CHANGES.md #105).
    The key is a fingerprint: no email, address or health data."""
    __tablename__ = "security_events"

    event_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    key = db.Column(db.String(64), nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, index=True)


# The day the Privacy Notice last changed. A change to what it says needs a new date here and in PrivacyPage.jsx: then
# everybody is asked again.
PRIVACY_VERSION = "2026-12-26"


class PrivacyConsent(db.Model):
    """Who accepted which version of the Privacy Notice, and when (CHANGES.md #109). Rows are only added, never changed."""
    __tablename__ = "privacy_consents"
    __table_args__ = (db.UniqueConstraint("user_id", "version", name="uq_consent_user_version"),)

    consent_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=False)
    version = db.Column(db.String(20), nullable=False)
    accepted_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


def has_consent(user_id):
    """True when this account accepted the current Privacy Notice."""
    return PrivacyConsent.query.filter_by(user_id=user_id, version=PRIVACY_VERSION).first() is not None


def log_event(action, description=None, user_id=None):
    """Add one activity log row (Table 3.33). The caller commits the session."""
    db.session.add(SystemLog(action=action, description=description, user_id=user_id))


def from_older_model(prediction):
    """True for a smoker's result saved before the smoking effect was added (CHANGES.md #29). Its saved score is kept, but
    the current model gives another one for the same answers."""
    smoke = next((item for item in (prediction.shap.all_shap_values if prediction.shap else [])
                  if item["feature"] == "smoke"), None)
    return bool(smoke and smoke["value"] and not smoke.get("adjusted"))


def latest_prediction(user_id):
    """The user's most recent risk assessment, or None."""
    return (Prediction.query.filter_by(user_id=user_id)
            .order_by(Prediction.prediction_date.desc(), Prediction.prediction_id.desc()).first())
