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


# ---- Phase 20.5 (CHANGES.md #118): short titles, details in the steps, warnings in a field of their own ----

def week_of(client, headers, fake_llm, change, **body):
    """The saved week when the AI writes calendar_week() with each task passed through change(task)."""
    week = json.loads(calendar_week())
    for day in week["days"]:
        for tasks in day["blocks"].values():
            for task in tasks:
                change(task)
    fake_llm.reply = json.dumps(week)
    response = client.post("/api/action-plan", json={"length": 7, **body}, headers=headers)
    assert response.status_code == 201, response.get_json()
    return response.get_json()["plan"]["calendar"]["weeks"][0]


def tasks_of(week, kind):
    return [task for day in week["days"] for tasks in day["blocks"].values() for task in tasks if task["type"] == kind]


def test_the_ai_is_asked_for_short_titles_with_the_amounts_in_the_steps(client, user_headers, fake_llm, assess):
    assess(USUAL)
    prompt = plan(client, user_headers, fake_llm)
    assert "short title for a list" in prompt and "usually under 60 characters" in prompt
    assert "exact foods, amounts, durations and times" in prompt and "Never put a warning only in the steps" in prompt


def test_a_long_title_is_kept_whole(client, user_headers, fake_llm, assess):
    assess(USUAL)
    long = "Lunch with rice, grilled fish, two cups of vegetables and a bowl of clear soup without extra salt or sauce on top"
    week = week_of(client, user_headers, fake_llm, lambda task: task.update(task=long) if task["type"] == "meal" else None)
    assert {task["task"] for task in tasks_of(week, "meal")} == {long}


@pytest.mark.parametrize("profile, start", [
    ({"weight": 45}, "Keep it easy."), ({"age": 80}, "Keep it easy."), ({"ap_hi": 190, "ap_lo": 124}, "Start only after a doctor agrees.")])
def test_workouts_carry_a_warning_the_ai_cannot_leave_out(client, user_headers, fake_llm, assess, profile, start):
    assess({**USUAL, **profile})
    week = week_of(client, user_headers, fake_llm, lambda task: None)
    assert all(task["caution"].startswith(start) and "chest pain" in task["caution"] for task in tasks_of(week, "workout"))
    assert not any("caution" in task for kind in ("meal", "hydration", "sleep") for task in tasks_of(week, kind))


def test_a_heavy_drinker_is_warned_on_every_task_about_alcohol(client, user_headers, fake_llm, assess):
    def about_alcohol(task):
        if task["type"] == "sleep":
            task.update(type="habit", task="Catat minuman malam", steps=["Tulis bilangan minuman beralkohol."])
    malay = {**user_headers, "Accept-Language": "ms"}
    assess({**USUAL, "drinks_per_week": 40})
    week = week_of(client, malay, fake_llm, about_alcohol)
    assert all(task["caution"].startswith("Jangan berhenti minum alkohol secara mengejut.") for task in tasks_of(week, "habit"))
    assess(USUAL)  # 6 drinks a week
    assert not any("caution" in task for task in tasks_of(week_of(client, malay, fake_llm, about_alcohol), "habit"))


def test_the_ais_own_warning_is_kept_and_an_empty_one_is_dropped(client, user_headers, fake_llm, assess):
    assess(USUAL)
    def change(task):
        task["caution"] = {"meal": "Let the soup cool first.", "sleep": "", "hydration": None}.get(task["type"], [])
    week = week_of(client, user_headers, fake_llm, change)
    assert all(task["caution"] == "Let the soup cool first." for task in tasks_of(week, "meal"))
    assert not any("caution" in task for kind in ("sleep", "hydration", "workout") for task in tasks_of(week, kind))


@pytest.mark.parametrize("broken", [{"steps": []}, {"steps": None}, {"steps": [""]}, {"steps": "Walk"}, {"task": " "}, {"caution": ["a"]}])
def test_a_plan_with_missing_instructions_is_not_saved(client, user_headers, fake_llm, assess, broken):
    assess(USUAL)
    week = json.loads(calendar_week())
    week["days"][3]["blocks"]["evening"][0].update(broken)
    fake_llm.reply = json.dumps(week)
    assert client.post("/api/action-plan", json={"length": 7}, headers=user_headers).status_code == 503
    assert HealthPlan.query.count() == 0


def test_a_dangerous_warning_is_refused_like_any_other_text(client, user_headers, fake_llm, assess):
    assess(USUAL)
    week = json.loads(calendar_week())
    week["days"][0]["blocks"]["morning"][0]["caution"] = "Take 100 mg aspirin first."
    fake_llm.reply = json.dumps(week)
    assert client.post("/api/action-plan", json={"length": 7}, headers=user_headers).status_code == 503


def test_a_warning_that_talks_about_smoking_is_left_out(client, user_headers, fake_llm, assess):
    assess(USUAL)
    week = week_of(client, user_headers, fake_llm, lambda task: task.update(caution="If you feel shaky, smoke slowly as usual."))
    assert not any("caution" in task for kind in ("meal", "hydration", "sleep", "workout") for task in tasks_of(week, kind))


def test_a_step_that_repeats_the_title_is_dropped(client, user_headers, fake_llm, assess):
    assess(USUAL)
    def change(task):
        if task["type"] == "sleep":
            task["steps"] = ["in bed by 22:30.", "Dim the lights at 22:00."]
        elif task["type"] == "workout":
            task["steps"] = [task["task"]]  # the only instruction there is
    week = week_of(client, user_headers, fake_llm, change)
    assert {tuple(task["steps"]) for task in tasks_of(week, "sleep")} == {("Dim the lights at 22:00.",)}
    assert {tuple(task["steps"]) for task in tasks_of(week, "workout")} == {("15-minute brisk walk",)}


def test_the_day_number_is_not_written_twice(app):
    from app.services.llm_service import parse_week
    week = json.loads(calendar_week())
    week["days"][0]["title"], week["days"][1]["title"], week["days"][2]["title"] = "Hari 1: Mula ringan", "Day 2 - Move", "Day 3"
    assert [day["title"] for day in parse_week(json.dumps(week), 7)["days"]][:3] == ["Mula ringan", "Move", "Day 3"]


def test_a_warning_is_translated_and_an_old_week_has_none(monkeypatch):
    from app.services import llm_service as llm
    week = llm.parse_week(calendar_week(), 7)
    week["days"][0]["blocks"]["afternoon"][0]["caution"] = "Keep it easy."
    monkeypatch.setattr(llm, "chat", lambda system, messages, **_: "{}" if "proofread" in system else json.dumps({k: "MS " + v for k, v in json.loads(messages[0]["content"]).items()}))
    days = llm.translate_week(week, "ms")["days"]
    assert days[0]["blocks"]["afternoon"][0]["caution"] == "MS Keep it easy."
    assert "caution" not in days[1]["blocks"]["afternoon"][0]


def test_the_form_can_be_checked_without_saving_anything(client, user_headers, fake_llm, valid_input):
    calls = len(fake_llm.calls)
    response = client.post("/api/predict?check=1", json=valid_input, headers=user_headers)
    assert (response.status_code, response.get_json()) == (200, {"valid": True})
    assert Prediction.query.count() == 0 and len(fake_llm.calls) == calls
    wrong = client.post("/api/predict?check=1", json={**valid_input, "age": 5}, headers=user_headers)
    assert wrong.status_code == 400 and "age" in wrong.get_json()["fields"]


# ---- Malay wording (CHANGES.md #119) ----

def malay_week():
    week = json.loads(calendar_week(theme="Kurang rokok, lebih bergerak"))
    for day in week["days"]:
        day["blocks"]["morning"][0].update(task="Langau satu rokok malam", steps=["Jangan minum lebih daripada 1 gelas."])
        day["blocks"]["afternoon"][0].update(task="Berjalan santai 10 minit", steps=["Berjalan perlahan-lahan."])
    return week


def proofread(monkeypatch, corrections, seconds=30):
    """_proofread on the week above. corrections: {old text: new text}, or the raw reply, or an error."""
    from app.services import llm_service as llm

    def chat(system, messages, **options):
        if isinstance(corrections, Exception):
            raise corrections
        if isinstance(corrections, str):
            return corrections
        numbered = json.loads(messages[0]["content"])
        return json.dumps({key: corrections[text] for key, text in numbered.items() if text in corrections})
    monkeypatch.setattr(llm, "chat", chat)
    return llm._proofread(malay_week(), seconds)


def test_a_misspelled_malay_title_is_corrected(monkeypatch):
    week = proofread(monkeypatch, {"Langau satu rokok malam": "Tinggalkan satu rokok pada waktu malam",
                                   "Kurang rokok, lebih bergerak": "Kurangkan merokok dan lebih banyak bergerak"})
    assert week["theme"] == "Kurangkan merokok dan lebih banyak bergerak"
    assert {day["blocks"]["morning"][0]["task"] for day in week["days"]} == {"Tinggalkan satu rokok pada waktu malam"}
    assert week["days"][0]["blocks"]["afternoon"][0]["task"] == "Berjalan santai 10 minit"


@pytest.mark.parametrize("old, new", [
    ("Berjalan santai 10 minit", "Berjalan pantas selama 10 minit"),               # another intensity
    ("Berjalan santai 10 minit", "Berjalan santai selama 20 minit"),               # another amount
    ("Jangan minum lebih daripada 1 gelas.", "Minum lebih daripada 1 gelas."),     # a lost "do not"
    ("Langau satu rokok malam", "Tinggalkan satu rokok. " * 10),                   # extra text
    ("Langau satu rokok malam", "Ambil dos ubat anda, 500 mg"),                    # unsafe
    ("Berjalan perlahan-lahan.", "Berjalan perlahan-lahan sedikit."),              # more or less than before
])
def test_a_correction_that_changes_the_advice_is_refused(monkeypatch, old, new):
    assert proofread(monkeypatch, {old: new}) == proofread(monkeypatch, {})


@pytest.mark.parametrize("reply", ["not json", "[]", '{"999": "x", "0": 5, "1": ""}', None])
def test_the_plan_stays_as_written_when_proofreading_fails(monkeypatch, reply):
    from app.services.llm_service import LLMUnavailable
    assert proofread(monkeypatch, LLMUnavailable("timeout") if reply is None else reply)["days"][0]["blocks"]["morning"][0]["task"] == "Langau satu rokok malam"


def test_there_is_no_proofreading_without_time_or_in_english(monkeypatch, client, user_headers, fake_llm, assess):
    assess(USUAL)
    fake_llm.reply = calendar_week()
    for lang, calls in (("en", 1), ("ms", 2)):
        before = len(fake_llm.calls)
        assert client.post("/api/action-plan", json={"length": 7}, headers={**user_headers, "Accept-Language": lang}).status_code == 201
        assert len(fake_llm.calls) - before == calls
    assert proofread(monkeypatch, {"Langau satu rokok malam": "Tinggalkan satu rokok"}, seconds=1)["days"][0]["blocks"]["morning"][0]["task"] == "Langau satu rokok malam"


def test_a_correction_does_not_change_the_full_stops(monkeypatch):
    week = proofread(monkeypatch, {"Langau satu rokok malam": "Langkau satu rokok malam.", "Jangan minum lebih daripada 1 gelas.": "Jangan minum lebih daripada 1 gelas"})
    task = week["days"][0]["blocks"]["morning"][0]
    assert (task["task"], task["steps"]) == ("Langkau satu rokok malam", ["Jangan minum lebih daripada 1 gelas."])


def test_a_step_never_tells_the_user_to_smoke(client, user_headers, fake_llm, assess):
    def change(task):
        task.update(steps=[
            "Langsaikan satu batang rokok malam ini.", "Smoke one cigarette slowly.", "Smoke one fewer cigarette than yesterday.",
            "Tulis perasaan anda sebelum hisap rokok."])
    assess(USUAL)
    week = week_of(client, user_headers, fake_llm, change)
    assert week["days"][0]["blocks"]["morning"][0]["steps"] == ["Smoke one fewer cigarette than yesterday.", "Tulis perasaan anda sebelum hisap rokok."]


# ---- Final regression (CHANGES.md #121) ----

@pytest.mark.parametrize("text, removed", [
    ("Hisap rokok hanya di luar rumah", True), ("Hisap rokok hanya selepas sarapan", True), ("Merokok hanya selepas makan", True),
    ("Smoke only after breakfast", True), ("Light a cigarette after lunch", True), ("Habiskan satu batang rokok", True),
    ("Light stretching instead of a cigarette", False), ("Smoke-free morning walk", False), ("Smoke break? Drink water, not a cigarette", False),
    ("Smoke no more than 6 cigarettes today", False), ("Hisap satu batang rokok kurang daripada semalam", False),
    ("Tinggalkan satu rokok selepas makan malam", False), ("Catat bilangan rokok yang dihisap", False)])
def test_what_counts_as_an_instruction_to_smoke(text, removed):
    from app.services.llm_service import SMOKE_ONE
    assert bool(SMOKE_ONE.match(text)) == removed


@pytest.mark.parametrize("lang, title, safe", [("ms", "Hisap rokok hanya di luar rumah", "Tinggalkan satu batang rokok hari ini"),
                                                ("en", "Smoke only after breakfast", "Skip one cigarette today")])
def test_a_title_never_tells_the_user_to_smoke(client, user_headers, fake_llm, assess, lang, title, safe):
    assess(USUAL)
    headers = {**user_headers, "Accept-Language": lang}
    week = week_of(client, headers, fake_llm, lambda task: task.update(task=title, steps=["Go to the balcony."]) if task["type"] == "hydration" else None)
    changed = week["days"][0]["blocks"]["morning"][0]
    assert changed["task"] == safe and "Go to the balcony." not in changed["steps"] and len(changed["steps"]) == 1
    # The other tasks and their order stay, so ticks still fit.
    assert [task["task"] for task in week["days"][0]["blocks"]["morning"][1:]] == ["Oats with banana"]


def test_a_task_with_only_an_instruction_to_smoke_becomes_a_safe_one(client, user_headers, fake_llm, assess):
    assess(USUAL)
    week = week_of(client, user_headers, fake_llm, lambda task: task.update(steps=["Smoke one cigarette slowly."]) if task["type"] == "sleep" else None)
    assert {task["task"] for task in week["days"][0]["blocks"]["evening"]} == {"Grilled fish and vegetables", "Skip one cigarette today"}


def test_a_saved_older_plan_gets_the_same_safeguards(client, user_headers, fake_llm, assess):
    from app import db
    assess({**USUAL, "ap_hi": 190, "ap_lo": 124})
    week_of(client, user_headers, fake_llm, lambda task: None)
    saved = HealthPlan.query.one()
    calendar = json.loads(saved.plan_text)
    for day in calendar["weeks"][0]["days"]:
        day["blocks"]["afternoon"][0].pop("caution")
        day["blocks"]["morning"][0].update(task="Smoke only after breakfast")
    saved.plan_text = json.dumps(calendar)
    db.session.commit()
    week = client.get("/api/action-plan", headers=user_headers).get_json()["plan"]["calendar"]["weeks"][0]
    assert all(task["caution"].startswith("Start only after a doctor agrees.") for task in tasks_of(week, "workout"))
    assert week["days"][0]["blocks"]["morning"][0]["task"] == "Skip one cigarette today"
    assert "Smoke only" in HealthPlan.query.one().plan_text  # only what is shown changes, not the saved plan


def test_the_fixed_warnings_of_a_translated_plan_are_our_own_words(client, user_headers, fake_llm, assess, monkeypatch):
    from app.services import llm_service as llm
    assess({**USUAL, "ap_hi": 190, "ap_lo": 124})
    week_of(client, user_headers, fake_llm, lambda task: None)
    monkeypatch.setattr(llm, "chat", lambda system, messages, **_: "{}" if "proofread" in system else json.dumps(
        {k: "Teks" for k in json.loads(messages[0]["content"])}))
    # The numbers of some texts are lost in this fake translation, so the test only looks at the warnings.
    monkeypatch.setattr(llm, "_same_numbers", lambda *_: True)
    reply = client.post("/api/action-plan/translate", json={"week": 1}, headers={**user_headers, "Accept-Language": "ms"}).get_json()
    week = reply["plan"]["calendar"]["weeks"][0]
    assert week["language"] == "ms"
    assert {task["caution"] for task in tasks_of(week, "workout")} == {f"{llm.DOCTOR_FIRST['ms']} {llm.WORKOUT_CAUTION['ms']}"}


def test_a_translation_may_not_make_an_easy_walk_brisk(monkeypatch):
    from app.services import llm_service as llm
    week = llm.parse_week(calendar_week(), 7)
    week["days"][0]["blocks"]["afternoon"][0]["task"] = "Easy walk"
    said = {"Easy walk": "Berjalan pantas", "15-minute brisk walk": "Berjalan pantas 15 minit"}
    monkeypatch.setattr(llm, "chat", lambda system, messages, **_: "{}" if "proofread" in system else json.dumps(
        {k: said.get(v, "MS " + v) for k, v in json.loads(messages[0]["content"]).items()}))
    days = llm.translate_week(week, "ms")["days"]
    assert [day["blocks"]["afternoon"][0]["task"] for day in days[:2]] == ["Easy walk", "Berjalan pantas 15 minit"]


@pytest.mark.parametrize("old, new", [("Berjalan santai 10 minit", "Berlari santai 10 minit"),
                                      ("Berjalan perlahan-lahan.", "Berjalan perlahan-lahan dengan kuat."),
                                      ("Berjalan perlahan-lahan.", "Jumpa doktor segera, berjalan perlahan-lahan.")])
def test_a_correction_may_not_add_effort_or_urgency(monkeypatch, old, new):
    assert proofread(monkeypatch, {old: new}) == proofread(monkeypatch, {})
