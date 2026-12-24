"""Regression tests for the functional audit (CHANGES.md #102)."""
import json
import threading

import pytest

from tests.conftest import calendar_week


def test_a_whole_30_day_plan_can_be_saved(client, user_headers, fake_llm, valid_input):
    # Real weeks are 14-19 KB. Four of them did not fit in a TEXT column (65,535 bytes).
    client.post("/api/predict", json=valid_input, headers=user_headers)
    fake_llm.reply = calendar_week(step_text="Walk slowly. " * 42)
    created = client.post("/api/action-plan", json={"length": 30}, headers=user_headers)
    assert 16_000 < len(json.dumps(created.get_json()["plan"]["calendar"])) < 25_000
    for week in (2, 3, 4, 5):
        if week == 5:
            fake_llm.reply = calendar_week(step_text="Walk slowly. " * 42, days=2)
        assert client.post("/api/action-plan/next-week", headers=user_headers).status_code == 201, week
    plan = client.get("/api/action-plan", headers=user_headers).get_json()["plan"]
    assert sum(len(week["days"]) for week in plan["calendar"]["weeks"]) == 30


def test_the_explanation_prompt_uses_words_and_the_right_lifestyle_rule(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", json={**valid_input, "smoke": 1, "cholesterol": 3, "cigarettes_per_day": 20}, headers=user_headers)
    prompt = fake_llm.calls[-1]["messages"][0]["content"]
    assert "Cholesterol level (value: Well above normal)" in prompt  # not the stored code 3
    assert "only uses Yes/No for these" not in prompt  # cigarettes per day do change the score
    assert "cigarettes per day change the score" in prompt.lower()


@pytest.mark.parametrize("space", [" ", "\u00a0", "\u202f"])
def test_a_dose_in_a_plan_is_blocked_with_any_kind_of_space(client, user_headers, fake_llm, valid_input, space):
    client.post("/api/predict", json=valid_input, headers=user_headers)
    fake_llm.reply = calendar_week(step_text=f"Take 50{space}mg after breakfast")
    assert client.post("/api/action-plan", json={"length": 7}, headers=user_headers).status_code == 503


def test_two_admins_cannot_deactivate_each_other_at_the_same_moment(app, make_user, monkeypatch):
    from app import db
    from app.auth import make_token
    from app.models import User
    from app.routes import admin

    users = [make_user("a@test.com", role="admin"), make_user("b@test.com", role="admin")]
    ids = [user.user_id for user in users]
    headers = [{"Authorization": f"Bearer {make_token(user)}"} for user in users]
    db.session.commit()
    both_ready = threading.Barrier(2, timeout=10)
    count = admin._other_active_admins

    def wait_then_count(user):
        both_ready.wait()
        return count(user)
    monkeypatch.setattr(admin, "_other_active_admins", wait_then_count)

    codes = []

    def deactivate(me, other):
        codes.append(app.test_client().patch(f"/api/admin/users/{ids[other]}", json={"status": "inactive"},
                                             headers=headers[me]).status_code)
    threads = [threading.Thread(target=deactivate, args=pair) for pair in ((0, 1), (1, 0))]
    [thread.start() for thread in threads]
    [thread.join(20) for thread in threads]
    db.session.rollback()
    assert sorted(codes) == [200, 400]
    assert User.query.filter_by(role="admin", status="active").count() == 1
