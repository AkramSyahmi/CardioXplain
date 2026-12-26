"""Nobody's health answers are taken or sent to the AI before the Privacy Notice is accepted (CHANGES.md #109)."""
import re
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from app import db
from app.models import PRIVACY_VERSION, HealthPlan, Prediction, PrivacyConsent, SystemLog
from tests.conftest import TEST_PASSWORD, _headers_for

ACCEPT = {"privacy_accepted": True, "privacy_version": PRIVACY_VERSION}
NEW_USER = {"full_name": "Ali", "email": "ali@test.com", "password": TEST_PASSWORD, **ACCEPT}
MESSAGE = "Please read and accept the Privacy Notice."


def sign_in(client, email):
    reply = client.post("/api/auth/login", json={"email": email, "password": TEST_PASSWORD}).get_json()
    return reply["user"], {"Authorization": f"Bearer {reply['token']}"}


def accept(client, headers, **changes):
    return client.post("/api/auth/privacy-consent", json={**ACCEPT, **changes}, headers=headers)


def health_requests(app):
    """Every endpoint that takes health answers or uses the AI, read from the app itself."""
    return [rule.rule.replace("<int:prediction_id>", "1") for rule in app.url_map.iter_rules()
            if "POST" in rule.methods and not rule.rule.startswith(("/api/auth", "/api/admin"))]


def test_an_existing_account_is_stopped_everywhere_until_it_accepts(app, client, make_user, fake_llm, valid_input):
    headers = _headers_for(make_user("old@test.com", consent=False))
    paths = health_requests(app)
    assert len(paths) == 8
    for path in paths:
        reply = client.post(path, json=valid_input, headers=headers)
        assert (reply.status_code, reply.get_json()["error"]) == (403, MESSAGE), path
    assert fake_llm.calls == [] and Prediction.query.count() == 0 and HealthPlan.query.count() == 0

    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["privacy_accepted"] is False
    reply = accept(client, headers)
    assert reply.status_code == 200 and reply.get_json()["user"]["privacy_accepted"] is True
    assert client.post("/api/predict", json=valid_input, headers=headers).status_code == 201


def test_without_consent_you_can_still_sign_in_read_your_results_and_sign_out(client, make_user):
    make_user("old@test.com", consent=False)
    user, headers = sign_in(client, "old@test.com")
    assert user["privacy_accepted"] is False
    assert client.get("/api/history", headers=headers).status_code == 200
    assert client.post("/api/auth/logout", headers=headers).status_code == 200


def test_a_new_account_records_the_time_and_version(client, fake_llm, valid_input):
    before = datetime.now() - timedelta(seconds=2)
    assert client.post("/api/auth/register", json=NEW_USER).status_code == 201
    consent = PrivacyConsent.query.one()
    assert consent.version == PRIVACY_VERSION and before <= consent.accepted_at <= datetime.now() + timedelta(seconds=2)
    user, headers = sign_in(client, "ali@test.com")
    assert user["privacy_accepted"] is True and consent.user_id == user["user_id"]
    assert client.post("/api/predict", json=valid_input, headers=headers).status_code == 201


def test_an_account_made_by_an_administrator_must_accept_itself(client, admin_headers, fake_llm, valid_input):
    made = client.post("/api/admin/users", headers=admin_headers, json={
        **NEW_USER, "email": "made@test.com", "role": "general_user"})  # an administrator cannot accept for someone else
    assert made.status_code == 201 and PrivacyConsent.query.filter_by(user_id=made.get_json()["user"]["user_id"]).count() == 0
    user, headers = sign_in(client, "made@test.com")
    assert user["privacy_accepted"] is False
    assert client.post("/api/predict", json=valid_input, headers=headers).status_code == 403
    accept(client, headers)
    assert client.post("/api/predict", json=valid_input, headers=headers).status_code == 201


@pytest.mark.parametrize("changes", [{"privacy_accepted": False}, {"privacy_accepted": "yes"}, {"privacy_accepted": None}])
def test_only_a_clear_yes_is_recorded(client, make_user, changes):
    headers = _headers_for(make_user("old@test.com", consent=False))
    assert accept(client, headers, **changes).status_code == 400
    assert PrivacyConsent.query.count() == 0


@pytest.mark.parametrize("version", ["2020-01-01", None, 5])
def test_an_older_notice_cannot_be_accepted(client, make_user, version):
    headers = _headers_for(make_user("old@test.com", consent=False))
    assert accept(client, headers, privacy_version=version).status_code == 409
    reply = client.post("/api/auth/register", json={**NEW_USER, "privacy_version": version})
    assert reply.status_code == 400 and "privacy_accepted" in reply.get_json()["fields"]
    assert PrivacyConsent.query.count() == 0


def test_accepting_again_never_changes_the_first_record(client, make_user):
    user = make_user("old@test.com", consent=False)
    first = datetime(2026, 12, 25, 9, 0)
    db.session.add(PrivacyConsent(user_id=user.user_id, version=PRIVACY_VERSION, accepted_at=first))
    db.session.commit()
    assert accept(client, _headers_for(user)).status_code == 200
    assert [c.accepted_at for c in PrivacyConsent.query] == [first]
    assert SystemLog.query.filter_by(action="PRIVACY_ACCEPTED").count() == 0


def test_a_new_version_asks_again_and_keeps_the_old_record(client, make_user, valid_input):
    user = make_user("old@test.com", consent=False)
    db.session.add(PrivacyConsent(user_id=user.user_id, version="2026-01-01"))
    db.session.commit()
    headers = _headers_for(user)
    assert client.post("/api/predict", json=valid_input, headers=headers).status_code == 403
    accept(client, headers)
    assert {c.version for c in PrivacyConsent.query} == {"2026-01-01", PRIVACY_VERSION}


def test_consent_belongs_to_the_signed_in_account(client, make_user):
    other = make_user("other@test.com", consent=False)
    me = make_user("me@test.com", consent=False)
    accept(client, _headers_for(me), user_id=other.user_id)
    assert [c.user_id for c in PrivacyConsent.query] == [me.user_id]
    assert client.post("/api/auth/privacy-consent", json=ACCEPT).status_code == 401


def test_the_page_shows_the_version_the_server_records():
    page = (Path(__file__).parents[2] / "frontend/src/pages/PrivacyPage.jsx").read_text(encoding="utf8")
    assert re.search(r'PRIVACY_VERSION = "([^"]+)"', page)[1] == PRIVACY_VERSION
    day = datetime.strptime(PRIVACY_VERSION, "%Y-%m-%d")
    assert f"Last changed on {day.day} {day:%B %Y}." in page
