"""Phase 20.1 (CHANGES.md #114): the health plan always comes from the saved assessment. What was tried in the What-If
simulator can only become an optional focus, without its numbers. All profiles are invented."""
import json

import pytest

from app import db
from app.models import HealthPlan, Prediction
from conftest import calendar_week

NEVER_AS_FACT = "Smoking: 0 cigarettes"
# Underweight, drinks heavily, smokes and hardly moves: every safety rule about habits applies.
FRAIL = {"age": 50, "height": 165, "weight": 48, "cigarettes_per_day": 15, "drinks_per_week": 40, "activity_minutes": 20}
# Nothing special: no safety rule applies.
USUAL = {"age": 40, "height": 170, "weight": 68, "ap_hi": 120, "ap_lo": 80, "cholesterol": 1, "gluc": 1,
         "cigarettes_per_day": 11, "drinks_per_week": 6, "activity_minutes": 35}


@pytest.fixture
def assess(client, user_headers, fake_llm, valid_input):
    def _assess(profile):
        form = {name: value for name, value in valid_input.items() if name not in ("smoke", "alco", "active")}
        assert client.post("/api/predict", json={**form, **profile}, headers=user_headers).status_code == 201
    return _assess


def simulate(client, headers, fake_llm, changes):
    fake_llm.reply = "Text."
    response = client.post("/api/simulation", json=changes, headers=headers)
    assert response.status_code == 200
    return response.get_json()["plan_focus"]


def plan(client, headers, fake_llm, **body):
    fake_llm.reply = calendar_week()
    response = client.post("/api/action-plan", json={"length": 7, **body}, headers=headers)
    assert response.status_code == 201
    return fake_llm.calls[-1]["messages"][0]["content"]


@pytest.mark.parametrize("changes, focus", [
    ({"cigarettes_per_day": 0, "drinks_per_week": 1, "activity_minutes": 150}, ["smoking", "alcohol", "exercise"]),  # beneficial
    ({"cigarettes_per_day": 37, "drinks_per_week": 53, "activity_minutes": 0}, []),                                  # adverse
    ({"cigarettes_per_day": 5, "drinks_per_week": 53}, ["smoking"]),                                                 # mixed
    ({"weight": 58}, []), ({"weight": 97}, [])])                                                                     # weight is never a goal
def test_only_healthier_habits_become_a_focus(client, user_headers, fake_llm, assess, changes, focus):
    assess(USUAL)
    assert simulate(client, user_headers, fake_llm, changes) == focus
    prompt = plan(client, user_headers, fake_llm, focus=focus)
    # The saved assessment is the only source of facts, and no number that was tried is in the prompt.
    assert "Smoking: 11 cigarettes per day" in prompt and "Alcohol intake: 6 drinks per week" in prompt
    assert "Physical activity: 35 minutes" in prompt and "Weight: 68.0 kg" in prompt
    for tried in ("37 cigarettes", "53 drinks", "5 cigarettes", "1 drinks", "0 cigarettes", "150 minutes of", "58.0 kg", "97.0 kg"):
        assert tried not in prompt.replace("35 minutes", "")
    assert ("only a preference" in prompt) == bool(focus)


def test_a_simulation_without_changes_gives_no_focus(client, user_headers, fake_llm, assess):
    assess(USUAL)
    assert simulate(client, user_headers, fake_llm, {"cigarettes_per_day": 11}) == []
    assert "preference" not in plan(client, user_headers, fake_llm)


def test_every_safety_rule_stays_whatever_was_tried(client, user_headers, fake_llm, assess):
    assess(FRAIL)
    before = plan(client, user_headers, fake_llm)
    focus = simulate(client, user_headers, fake_llm, {"cigarettes_per_day": 0, "drinks_per_week": 0, "activity_minutes": 400, "weight": 70})
    # More exercise and less alcohol both need a doctor's advice first here. In a real test the AI answered the wish for
    # less alcohol with an evening without any, although the prompt said not to stop suddenly.
    assert focus == ["smoking"]
    after = plan(client, user_headers, fake_llm, focus=[*focus, "alcohol", "exercise"])
    for rule in ("is underweight. Never suggest losing weight", "dangerous for heavy drinkers to stop suddenly", "keep workouts light"):
        assert rule in before and rule in after
        assert after.index("only a preference") < after.index(rule)  # the safety rules have the last word
    assert "drinking less alcohol" not in after and "being more active" not in after and NEVER_AS_FACT not in after


@pytest.mark.parametrize("profile", [
    {"ap_hi": 210, "ap_lo": 125}, {"age": 80}, {"weight": 45}, {"ap_hi": 180, "ap_lo": 110, "cholesterol": 3, "age": 64},
    {"activity_minutes": 200}])
def test_more_exercise_is_not_right_for_everybody(client, user_headers, fake_llm, assess, profile):
    assess({**USUAL, **profile})
    assert simulate(client, user_headers, fake_llm, {"activity_minutes": 600}) == []
    assert "being more active" not in plan(client, user_headers, fake_llm, focus=["exercise"])


@pytest.mark.parametrize("drinks, focus", [(34, ["alcohol"]), (35, []), (60, [])])
def test_heavy_drinkers_get_no_alcohol_focus(client, user_headers, fake_llm, assess, drinks, focus):
    assess({**USUAL, "drinks_per_week": drinks})
    assert simulate(client, user_headers, fake_llm, {"drinks_per_week": 0}) == focus
    assert ("alcohol-free day or evening" in plan(client, user_headers, fake_llm)) == (not focus)


def test_a_focus_must_fit_the_assessment(client, user_headers, fake_llm, assess):
    assess({**USUAL, "cigarettes_per_day": 0, "drinks_per_week": 0})
    assert "preference" not in plan(client, user_headers, fake_llm, focus=["smoking", "alcohol"])


@pytest.mark.parametrize("focus", ["smoking", ["weight"], [1], [["smoking"]], {"smoking": 1}])
def test_an_unknown_focus_is_refused(client, user_headers, fake_llm, assess, focus):
    assess(USUAL)
    response = client.post("/api/action-plan", json={"length": 7, "focus": focus}, headers=user_headers)
    assert response.status_code == 400 and HealthPlan.query.count() == 0


def test_values_from_a_page_that_was_still_open_are_ignored(client, user_headers, fake_llm, assess):
    """The website before this fix sent the simulated values as "lifestyle"."""
    assess(FRAIL)
    prompt = plan(client, user_headers, fake_llm, lifestyle={"cigarettes_per_day": 0, "drinks_per_week": 0, "weight": 70})
    assert "Smoking: 15 cigarettes per day" in prompt and "is underweight" in prompt


def test_later_weeks_use_the_assessment_and_keep_the_focus(client, user_headers, fake_llm, assess):
    assess(FRAIL)
    plan(client, user_headers, fake_llm, length=30, focus=["smoking"])
    for _ in range(4):
        fake_llm.reply = calendar_week(days=min(7, 30 - 7 * len(json.loads(HealthPlan.query.one().plan_text)["weeks"])))
        response = client.post("/api/action-plan/next-week", headers=user_headers)
        assert response.status_code == 201 and response.get_json()["plan"]["from_simulation"] is False
        prompt = fake_llm.calls[-1]["messages"][0]["content"]
        assert "Smoking: 15 cigarettes per day" in prompt and "is underweight" in prompt and "stop suddenly" in prompt
        assert "smoking fewer cigarettes" in prompt and "Start gently" in prompt


def test_an_existing_30_day_plan_from_simulated_values_is_put_right(client, user_headers, fake_llm, assess):
    assess(FRAIL)
    plan(client, user_headers, fake_llm, length=30)
    saved = HealthPlan.query.one()
    calendar = json.loads(saved.plan_text)
    assert client.get("/api/action-plan", headers=user_headers).get_json()["plan"]["from_simulation"] is False
    # As the version before this fix saved it.
    calendar.pop("focus")
    calendar["lifestyle"].update(smoke=0, cigarettes_per_day=0, alco=0, drinks_per_week=0, weight=70.0, bmi=25.71)
    saved.plan_text = json.dumps(calendar)
    db.session.commit()
    first_week = calendar["weeks"][0]

    assert client.get("/api/action-plan", headers=user_headers).get_json()["plan"]["from_simulation"] is True
    response = client.post("/api/action-plan/next-week", headers=user_headers)
    assert response.status_code == 201
    prompt = fake_llm.calls[-1]["messages"][0]["content"]
    assert "Smoking: 15 cigarettes per day" in prompt and "is underweight" in prompt and "stop suddenly" in prompt
    assert "Start gently" not in prompt  # week 1 was written for other values, so week 2 does not build on it
    result = response.get_json()["plan"]
    assert result["from_simulation"] is True and len(result["calendar"]["weeks"]) == 2
    assert json.loads(HealthPlan.query.one().plan_text)["weeks"][0] == first_week  # nothing saved is changed


def test_the_assessment_itself_is_never_changed(client, user_headers, fake_llm, assess):
    assess(FRAIL)
    before = Prediction.query.one().inputs.to_dict()
    plan(client, user_headers, fake_llm, focus=simulate(client, user_headers, fake_llm, {"cigarettes_per_day": 0, "weight": 70}))
    db.session.expire_all()
    assert Prediction.query.one().inputs.to_dict() == before


def test_an_old_yes_no_assessment_gets_a_focus_too(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", json={**valid_input, "smoke": 1, "alco": 1, "active": 0}, headers=user_headers)
    assert simulate(client, user_headers, fake_llm, {"smoke": 0, "alco": 0}) == ["smoking"]  # how much alcohol is not known


def test_consent_is_still_needed(client, make_user, fake_llm):
    from conftest import _headers_for
    headers = _headers_for(make_user("new@test.com", consent=False))
    for path in ("/api/action-plan", "/api/action-plan/next-week", "/api/simulation"):
        assert client.post(path, json={"focus": ["smoking"]}, headers=headers).status_code == 403
    assert fake_llm.calls == []
