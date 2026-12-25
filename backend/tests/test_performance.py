"""Performance rules (docs/performance-audit.md, CHANGES.md #104)."""
import json
import threading
import types

import pytest
from sqlalchemy import event

from app import db
from app.services import llm_service as llm
from tests.conftest import calendar_week


@pytest.fixture
def queries(app):
    seen = []

    def count(_conn, _cursor, statement, *_rest):
        seen.append(statement)
    event.listen(db.engine, "before_cursor_execute", count)
    yield seen
    event.remove(db.engine, "before_cursor_execute", count)


def fake_client(create):
    completions = types.SimpleNamespace(create=create)
    return lambda **_options: types.SimpleNamespace(chat=types.SimpleNamespace(completions=completions))


def answer(text):
    return types.SimpleNamespace(choices=[types.SimpleNamespace(message=types.SimpleNamespace(content=text))])


def test_history_needs_the_same_number_of_queries_for_any_number_of_results(client, user_headers, fake_llm, valid_input, queries):
    def count():
        db.session.expire_all()
        queries.clear()
        assert client.get("/api/history", headers=user_headers).status_code == 200
        return len(queries)
    for _ in range(2):
        client.post("/api/predict", headers=user_headers, json=valid_input)
    few = count()
    for _ in range(6):
        client.post("/api/predict", headers=user_headers, json=valid_input)
    assert count() == few <= 3


def test_a_calendar_plan_is_sent_once(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", headers=user_headers, json=valid_input)
    fake_llm.reply = calendar_week()
    created = client.post("/api/action-plan", headers=user_headers, json={"length": 7}).get_json()["plan"]
    loaded = client.get("/api/action-plan", headers=user_headers).get_json()["plan"]
    assert created["calendar"] == loaded["calendar"] and created["plan_text"] is loaded["plan_text"] is None


def test_health_data_is_never_kept_by_the_browser(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", headers=user_headers, json=valid_input)
    for path in ("/api/history", "/api/simulation", "/api/action-plan", "/api/auth/me"):
        assert client.get(path, headers=user_headers).headers["Cache-Control"] == "no-store"


def test_a_new_result_has_its_date_so_the_page_need_not_ask_again(client, user_headers, fake_llm, valid_input):
    new = client.post("/api/predict", headers=user_headers, json=valid_input).get_json()
    saved = client.get(f"/api/history/{new['prediction_id']}", headers=user_headers).get_json()
    assert new["prediction_date"] == saved["prediction_date"]


def test_no_database_connection_is_held_while_the_ai_writes(client, user_headers, monkeypatch, valid_input):
    held, pool = [], db.engine.pool  # the worker thread has no app context, so take the pool here

    def create(**_request):
        held.append(pool.checkedout())
        return answer("This is an estimate, not a diagnosis.")
    monkeypatch.setattr(llm, "OpenAI", fake_client(create))
    assert client.post("/api/predict", headers=user_headers, json=valid_input).status_code == 201
    assert client.post("/api/navigator", headers=user_headers, json={"message": "What is cholesterol?"}).status_code == 200
    assert held == [0, 0]


@pytest.mark.parametrize("people, options", [(12, {}), (6, {"long_reply": True})])
def test_many_people_can_wait_for_the_ai_at_the_same_time(app, monkeypatch, people, options):
    together = threading.Barrier(people, timeout=5)  # opens only when all of them are being answered at once

    def create(**_request):
        together.wait()
        return answer("ok")
    monkeypatch.setattr(llm, "OpenAI", fake_client(create))
    replies = []

    def ask():
        with app.app_context():
            replies.append(llm.chat("s", [{"role": "user", "content": "q"}], **options))
    threads = [threading.Thread(target=ask) for _ in range(people)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert replies == ["ok"] * people


@pytest.mark.parametrize("written, used", [("hydrate", "hydration"), ("exercise", "workout"), ("Meal", "meal"), ("rest", "habit")])
def test_a_plan_is_not_thrown_away_for_a_wrong_task_label(app, written, used):
    """A real 63-task week was refused because one task said "hydrate"."""
    week = llm.parse_week(calendar_week().replace('"hydration"', f'"{written}"'), 7)
    assert week["days"][0]["blocks"]["morning"][0]["type"] == used


def test_a_task_without_a_label_is_still_refused(app):
    with pytest.raises(llm.LLMUnavailable):
        llm.parse_week(calendar_week().replace('"type": "hydration", ', ""), 7)


def long_week():
    week = json.loads(calendar_week())
    for day in week["days"]:
        for block in day["blocks"].values():
            for task in block:
                task["task"] += f" on day {day['day']}"
    return {**week, "week": 1}


def test_a_week_is_translated_in_two_halves_at_the_same_time(app, monkeypatch):
    together = threading.Barrier(2, timeout=5)

    def create(**request):
        together.wait()
        return answer(json.dumps({key: f"MS {text}" for key, text in json.loads(request["messages"][-1]["content"]).items()}))
    monkeypatch.setattr(llm, "OpenAI", fake_client(create))
    week = long_week()
    translated = llm.translate_week(week, "ms")
    assert translated["theme"] == "MS Start gently"
    for day, words in zip(week["days"], translated["days"]):
        for block, tasks in day["blocks"].items():
            assert [t["task"] for t in words["blocks"][block]] == [f"MS {t['task']}" for t in tasks]


def test_half_a_translation_is_not_saved(app, monkeypatch):
    def create(**request):
        texts = json.loads(request["messages"][-1]["content"])
        if "0" in texts:
            return answer(json.dumps({key: f"MS {text}" for key, text in texts.items()}))
        raise RuntimeError("no answer")
    monkeypatch.setattr(llm, "OpenAI", fake_client(create))
    with pytest.raises(llm.LLMUnavailable):
        llm.translate_week(long_week(), "ms")
