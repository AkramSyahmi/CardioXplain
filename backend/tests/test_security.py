"""Security rules (docs/security-audit.md, CHANGES.md #105). Made-up people in the separate test database."""
import logging
import os
import subprocess
import sys
from pathlib import Path

import pytest

from app import create_app, db
from app.models import PRIVACY_VERSION, HealthPlan, Prediction, SecurityEvent, SystemLog, User
from tests.conftest import TEST_PASSWORD, _headers_for, calendar_week

BACKEND = Path(__file__).parent.parent
NEW_USER = {"full_name": "Ali", "email": "ali@test.com", "password": TEST_PASSWORD, "privacy_accepted": True,
            "privacy_version": PRIVACY_VERSION}


def sign_in(client, email, password=TEST_PASSWORD, address="10.0.0.1"):
    return client.post("/api/auth/login", json={"email": email, "password": password},
                       environ_overrides={"REMOTE_ADDR": address})


# ---- Guessing passwords ----

def test_password_guessing_is_stopped(client, make_user):
    make_user("ali@test.com")
    assert [sign_in(client, "ali@test.com", "Wrong123").status_code for _ in range(5)] == [401] * 5
    blocked = sign_in(client, "ali@test.com")  # even the right password now, or the block would confirm a guess
    assert blocked.status_code == 429 and "token" not in blocked.get_json()
    assert int(blocked.headers["Retry-After"]) == 15 * 60
    assert sign_in(client, "ALI@test.com ").status_code == 429  # the same account written another way


def test_a_stranger_cannot_lock_someone_out(client, make_user):
    make_user("ali@test.com")
    for _ in range(6):
        sign_in(client, "ali@test.com", "Wrong123", address="10.0.0.9")
    assert sign_in(client, "ali@test.com", address="10.0.0.1").status_code == 200


def test_one_address_cannot_try_many_accounts(client, app):
    codes = [sign_in(client, f"user{n}@test.com", "Wrong123").status_code for n in range(51)]
    assert codes == [401] * 50 + [429]


def test_a_correct_login_clears_earlier_mistakes(client, make_user):
    make_user("ali@test.com")
    for _ in range(3):
        for _ in range(4):
            sign_in(client, "ali@test.com", "Wrong123")
        assert sign_in(client, "ali@test.com").status_code == 200


def test_the_block_ends_by_itself(client, make_user):
    from datetime import timedelta
    make_user("ali@test.com")
    for _ in range(6):
        sign_in(client, "ali@test.com", "Wrong123")
    for event in SecurityEvent.query:
        event.created_at -= timedelta(minutes=16)
    db.session.commit()
    assert sign_in(client, "ali@test.com").status_code == 200


def test_attempts_are_stored_without_the_email_or_address(client, make_user):
    make_user("ali@test.com")
    sign_in(client, "ali@test.com", "Wrong123")
    assert SecurityEvent.query.count() == 2
    assert not any("ali" in e.key or "10.0.0" in e.key for e in SecurityEvent.query)


# ---- Sessions ----

def test_sign_out_ends_the_session_on_the_server(client, make_user):
    make_user("ali@test.com")
    phone, laptop = ({"Authorization": f"Bearer {sign_in(client, 'ali@test.com').get_json()['token']}"} for _ in range(2))
    assert client.post("/api/auth/logout", headers=phone).status_code == 200
    assert client.get("/api/auth/me", headers=phone).status_code == 401  # a copied token is useless now
    assert client.get("/api/auth/me", headers=laptop).status_code == 200  # the other device stays signed in
    assert client.post("/api/auth/logout").status_code == 401


def test_changed_and_old_tokens_are_refused(client, app, make_user):
    from itsdangerous import URLSafeTimedSerializer
    from app.auth import _password_fingerprint, make_token
    user = make_user("ali@test.com")
    payload = {"user_id": user.user_id, "pw": _password_fingerprint(user)}
    forged = URLSafeTimedSerializer("another-key", salt="auth-token").dumps({**payload, "sid": "1"})
    no_session = URLSafeTimedSerializer(app.config["SECRET_KEY"], salt="auth-token").dumps(payload)
    head, tail = make_token(user)[:-10], make_token(user)[-9:]
    for token in (forged, no_session, f"{head}{chr(65 + (tail[0] == chr(65)))}{tail}", "", "null"):
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


# ---- Who may open what ----

PUBLIC = {("GET", "/"), ("POST", "/api/auth/login"), ("POST", "/api/auth/register")}


def _endpoints(app):
    for rule in app.url_map.iter_rules():
        if rule.endpoint != "static" and not rule.rule.startswith("/api/_test"):
            for method in rule.methods - {"HEAD", "OPTIONS"}:
                yield method, rule.rule


def test_every_endpoint_checks_the_login_and_the_role(app, client, user_headers, admin_headers):
    """Reads the real list of endpoints, so a new one without a check fails here."""
    protected = [e for e in _endpoints(app) if e not in PUBLIC]
    assert len(protected) >= 18
    for method, rule in protected:
        path = rule.replace("<int:user_id>", "1").replace("<int:prediction_id>", "1")
        assert client.open(path, method=method, json={}).status_code == 401, (method, path)
        if not path.startswith("/api/auth"):
            wrong_role = user_headers if path.startswith("/api/admin") else admin_headers
            assert client.open(path, method=method, json={}, headers=wrong_role).status_code == 403, (method, path)


def test_another_persons_results_do_not_exist_for_you(client, user_headers, make_user, fake_llm, valid_input):
    mine = client.post("/api/predict", json=valid_input, headers=user_headers).get_json()["prediction_id"]
    other = _headers_for(make_user("other@test.com"))
    calls = len(fake_llm.calls)
    assert client.get(f"/api/history/{mine}", headers=other).status_code == 404
    assert client.post(f"/api/history/{mine}/translate", headers={**other, "Accept-Language": "ms"}).status_code == 404
    assert client.get("/api/history", headers=other).get_json()["predictions"] == []
    assert client.get("/api/simulation", headers=other).status_code == 404
    assert client.get("/api/action-plan", headers=other).status_code == 404
    db.session.add(HealthPlan(prediction_id=mine, plan_text="Walk every day."))
    db.session.commit()
    assert client.get(f"/api/action-plan/{mine}", headers=user_headers).status_code == 200
    theirs, missing = (client.get(f"/api/action-plan/{n}", headers=other) for n in (mine, 999999))
    assert theirs.status_code == missing.status_code == 404 and theirs.get_json() == missing.get_json()
    assert client.post(f"/api/action-plan/{mine}/translate", json={"week": 1}, headers=other).status_code == 404
    client.post("/api/navigator", json={"message": "Hi"}, headers=other)
    assert "latest risk category" not in fake_llm.calls[calls]["system"]


def test_nobody_can_choose_a_role_or_an_owner(client, user_headers, make_user, fake_llm, valid_input):
    assert client.post("/api/auth/register", json={**NEW_USER, "role": "admin", "status": "active"}).status_code == 201
    assert User.query.filter_by(email="ali@test.com").one().role == "general_user"
    victim = make_user("victim@test.com")
    client.post("/api/predict", json={**valid_input, "user_id": victim.user_id, "risk_score": 0}, headers=user_headers)
    assert Prediction.query.one().user_id != victim.user_id


def test_the_last_administrator_stays(client, make_user):
    admin = make_user("admin@test.com", role="admin")
    headers, url = _headers_for(admin), f"/api/admin/users/{admin.user_id}"
    make_user("off@test.com", role="admin", status="inactive")
    assert client.patch(url, json={"status": "inactive"}, headers=headers).status_code == 400
    assert client.patch(url, json={"role": "general_user"}, headers=headers).status_code == 400
    make_user("second@test.com", role="admin")
    assert client.patch(url, json={"status": "inactive"}, headers=headers).status_code == 400  # never yourself
    assert User.query.filter_by(role="admin", status="active").count() == 2


# ---- Input ----

@pytest.mark.parametrize("text", ["' OR 1=1 -- ", "admin@test.com' -- ", {"$ne": ""}, ["admin@test.com"], None, 1])
def test_sql_in_the_login_form_is_only_text(client, admin_headers, text):
    assert sign_in(client, text, text).status_code == 401


def test_other_websites_cannot_read_the_api(client, user_headers):
    evil = client.get("/api/auth/me", headers={**user_headers, "Origin": "https://evil.example"})
    assert evil.headers.get("Access-Control-Allow-Origin") != "https://evil.example"
    assert "Set-Cookie" not in client.post("/api/auth/login", json={}).headers  # no cookie, so nothing for CSRF to use
    assert evil.headers["X-Content-Type-Options"] == "nosniff" and evil.headers["X-Frame-Options"] == "DENY"


# ---- Health data and the AI ----

def test_account_must_accept_the_privacy_notice(client, app):
    for answer in ({}, {"privacy_accepted": False}, {"privacy_accepted": "yes"}):
        reply = client.post("/api/auth/register", json={**{k: v for k, v in NEW_USER.items() if k != "privacy_accepted"}, **answer})
        assert reply.status_code == 400 and "privacy_accepted" in reply.get_json()["fields"]
    assert client.post("/api/auth/register", json=NEW_USER).status_code == 201
    assert SystemLog.query.filter_by(action="REGISTER").one().description == "privacy notice accepted"


def test_the_ai_never_gets_the_name_or_email(client, make_user, fake_llm, valid_input):
    user = make_user("siti.binti@test.com")
    user.full_name = "Siti Secretname"
    db.session.commit()
    headers = _headers_for(user)
    client.post("/api/predict", json=valid_input, headers=headers)
    client.post("/api/simulation", json={"weight": 70}, headers=headers)
    fake_llm.reply = calendar_week()
    client.post("/api/action-plan", json={"length": 7}, headers=headers)
    client.post("/api/navigator", json={"message": "Hi"}, headers=headers)
    assert len(fake_llm.calls) == 4
    sent = str(fake_llm.calls)
    assert "Secretname" not in sent and "siti.binti" not in sent and "prediction_id" not in sent


def test_contact_details_in_a_question_stay_here(client, user_headers, fake_llm):
    question = ("I am ali.ahmad@mail.com, IC 900101-14-5678 or 900101145678, phone 012-345 6789 or +60123456789. "
                "My blood pressure was 145/95 on 12-11-2026 and I walk 10000 steps.")
    client.post("/api/navigator", headers=user_headers, json={
        "message": question, "history": [{"role": "user", "content": question}, {"role": "assistant", "content": "Call 03-7627 2929"}]})
    sent = str(fake_llm.calls[-1]["messages"])
    for private in ("ali.ahmad", "900101", "345 6789", "123456789"):
        assert private not in sent
    for needed in ("145/95", "12-11-2026", "10000 steps", "03-7627 2929"):
        assert needed in sent


def test_ai_requests_have_a_limit(client, app, user_headers, fake_llm, monkeypatch):
    monkeypatch.setitem(app.config, "AI_REQUESTS_PER_15_MINUTES", 3)
    codes = [client.post("/api/navigator", json={"message": "Hi"}, headers=user_headers).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429] and len(fake_llm.calls) == 3
    assert client.get("/api/history", headers=user_headers).status_code == 200  # only the AI is limited


def test_logs_hold_no_password_token_or_health_value(client, app, make_user, fake_llm, caplog, monkeypatch):
    """A database error used to print every value of the row: here the email, the password hash and the blood pressure."""
    from app.routes import predict
    caplog.set_level(logging.DEBUG)
    make_user("ali@test.com")
    token = sign_in(client, "ali@test.com").get_json()["token"]
    monkeypatch.setitem(app.config, "PROPAGATE_EXCEPTIONS", False)
    values = {"age": 50, "gender": "male", "height": 170, "weight": 80, "ap_hi": 147, "ap_lo": 93, "cholesterol": 2, "gluc": 1,
              "smoke": 0, "alco": 0, "active": 1}
    monkeypatch.setattr(predict, "assessment_problems", lambda data: ({**values, "bmi": 27.7, "age": "not a number"}, {}))
    monkeypatch.setattr(predict, "predict_probability", lambda v: .5)
    monkeypatch.setattr(predict, "explain", lambda v: None)
    monkeypatch.setattr(predict, "risk_narrative", lambda *a: ("text", "llm"))
    assert client.post("/api/predict", json=values, headers={"Authorization": f"Bearer {token}"}).status_code == 500
    db.session.rollback()
    written = caplog.text + " ".join(f"{e.action} {e.description}" for e in SystemLog.query)
    assert "prediction_inputs" in caplog.text  # the error itself is still there to investigate
    assert "147" not in written and TEST_PASSWORD not in written and token not in written and "scrypt" not in written


# ---- Settings ----

@pytest.mark.parametrize("key", ["", "change-me-to-a-long-random-string", "short"])
def test_a_guessable_secret_key_is_refused(key):
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app({"SECRET_KEY": key})


@pytest.mark.parametrize("setting, expected", [(None, "False"), ("0", "False"), ("1", "True")])
def test_debug_mode_is_off_unless_asked(setting, expected):
    env = {k: v for k, v in os.environ.items() if k != "FLASK_DEBUG"} | ({"FLASK_DEBUG": setting} if setting else {"FLASK_DEBUG": ""})
    code = ("import runpy, flask; flask.Flask.run = lambda self, **k: print('DEBUG', bool(k.get('debug')));"
            "runpy.run_path('run.py', run_name='__main__')")
    done = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60)
    assert f"DEBUG {expected}" in done.stdout, done.stderr[-500:]


def test_the_address_behind_a_proxy_is_only_read_when_set_up(make_user):
    from flask import request
    from tests.conftest import _test_database_url
    seen = {}
    for proxies in (0, 1):
        app = create_app({"SQLALCHEMY_DATABASE_URI": _test_database_url(), "TRUSTED_PROXIES": proxies})
        app.add_url_rule("/address", "address", lambda: request.remote_addr)
        seen[proxies] = app.test_client().get("/address", headers={"X-Forwarded-For": "9.9.9.9"}).text
    assert seen == {0: "127.0.0.1", 1: "9.9.9.9"}
