"""Demonstration with made-up people in their own database, so your real records are never touched (docs/demo-guide.md).

    venv\\Scripts\\python demo.py reset    make the demo database again (needs internet: the AI texts are real)
    venv\\Scripts\\python demo.py          start the backend with it, instead of run.py

The people and the dates of their earlier assessments are invented. Every score, SHAP value and AI text comes from the
real model and the real AI: nothing here sets a result.
"""
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pymysql
from dotenv import dotenv_values
from sqlalchemy.engine import make_url
from werkzeug.security import generate_password_hash

from app import create_app, db
from app.models import PRIVACY_VERSION, Prediction, User
from config import Config

DATABASE = "cardioxplain_demo_db"
PASSWORD = "Demo1234"  # only for made-up people on this computer
URL = make_url(Config.SQLALCHEMY_DATABASE_URI).set(database=DATABASE)

LOW = dict(age=42, gender="female", height=158, weight=56, ap_hi=115, ap_lo=75, cholesterol=1, gluc=1,
           cigarettes_per_day=0, drinks_per_week=0, activity_minutes=180)
MODERATE = dict(age=52, gender="male", height=170, weight=80, ap_hi=135, ap_lo=85, cholesterol=2, gluc=1,
                cigarettes_per_day=5, drinks_per_week=0, activity_minutes=60)
HIGH = dict(age=61, gender="male", height=168, weight=86, ap_hi=160, ap_lo=100, cholesterol=3, gluc=2,
            cigarettes_per_day=15, drinks_per_week=2, activity_minutes=30)
EARLIER = {**MODERATE, "weight": 84, "ap_hi": 150, "ap_lo": 95, "cigarettes_per_day": 12, "activity_minutes": 0}


def accounts():
    """The quick-login accounts of the login page (frontend/.env.local) when they exist, and three people with one result each."""
    quick = dotenv_values(Path(__file__).parent.parent / "frontend" / ".env.local")
    user, admin = ((quick.get(f"VITE_DEV_{who}_EMAIL") or f"{who.lower()}@demo.test", quick.get(f"VITE_DEV_{who}_PASSWORD") or PASSWORD)
                   for who in ("USER", "ADMIN"))
    return [("Demo Administrator", *admin, "admin", []),
            ("Farid Demo", *user, "general_user", [(56, EARLIER), (21, MODERATE)]),
            ("Aminah Demo", "aminah@demo.test", PASSWORD, "general_user", [(0, LOW)]),
            ("Raju Demo", "raju@demo.test", PASSWORD, "general_user", [(0, HIGH)])]


def reset():
    server = pymysql.connect(host=URL.host or "localhost", port=URL.port or 3306, user=URL.username, password=URL.password or "")
    with server.cursor() as cursor:  # only ever this one database
        cursor.execute(f"DROP DATABASE IF EXISTS {DATABASE}")
        cursor.execute(f"CREATE DATABASE {DATABASE} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
    server.close()
    app = make_app()
    with app.app_context():
        db.create_all()
        for name, email, password, role, _ in accounts():
            db.session.add(User(full_name=name, email=email.lower(), role=role, status="active",
                                password_hash=generate_password_hash(password)))
        db.session.commit()
    client = app.test_client()
    for name, email, password, role, assessments in accounts():
        token = client.post("/api/auth/login", json={"email": email, "password": password}).get_json()["token"]
        headers = {"Authorization": f"Bearer {token}"}
        if assessments:  # these invented people accept the notice like everyone else, through the API
            client.post("/api/auth/privacy-consent", json={"privacy_accepted": True, "privacy_version": PRIVACY_VERSION}, headers=headers)
        for days_ago, answers in assessments:
            result = client.post("/api/predict", json=answers, headers=headers).get_json()
            with app.app_context():
                db.session.get(Prediction, result["prediction_id"]).prediction_date = datetime.now() - timedelta(days=days_ago)
                db.session.commit()
            print(f"{name}: {result['risk_percent']}% {result['risk_category']}, explanation from: {result['narrative']['source']}")
        if assessments:
            plan = client.post("/api/action-plan", json={"length": 7}, headers=headers)
            print(f"{name}: 7-day plan {'ready' if plan.status_code == 201 else 'FAILED: ' + plan.get_json()['error']}")


def make_app():
    return create_app({"SQLALCHEMY_DATABASE_URI": URL.render_as_string(hide_password=False)})


if __name__ == "__main__":
    if sys.argv[1:] == ["reset"]:
        reset()
    else:
        make_app().run(port=int(os.getenv("PORT") or 5000))
