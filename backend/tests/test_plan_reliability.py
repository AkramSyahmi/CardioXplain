"""Real ways a health plan reply went wrong (docs/demo-readiness.md, CHANGES.md #106)."""
import json
import re

import pytest

from app.services import llm_service as llm
from tests.conftest import calendar_week

PROFILE = {"smoke": 0, "alco": 0, "active": 1, "weight": 56, "bmi": 22.4, "activity_minutes": 180}


def replies(monkeypatch, *texts, seconds=0):
    """The AI answers with these texts, one after the other. Each takes this long on a pretend clock."""
    calls, clock = [], [100.0]

    def chat(system, messages, **options):
        calls.append(options)
        clock[0] += seconds
        return texts[len(calls) - 1]
    monkeypatch.setattr(llm, "chat", chat)
    monkeypatch.setattr(llm.time, "monotonic", lambda: clock[0])
    return calls


def week():
    return llm.health_week("Low", .1, [], PROFILE, 1, 1, 7)


def only_day_1():
    full = json.loads(calendar_week())
    return json.dumps({**full, "days": full["days"][:1]})


def test_days_written_into_one_object_are_all_kept(app):
    """Seen from DeepSeek: }], "day": 2 instead of }]}, {"day": 2. It is valid JSON, but only the last day is left."""
    nested = json.loads(calendar_week())
    flat = json.dumps({**nested, "days": [{"day": d["day"], "title": d["title"], **d["blocks"]} for d in nested["days"]]})
    good = llm.parse_week(flat, 7)
    joined = flat.replace('}, {"day":', ', "day":')
    assert len(json.loads(joined)["days"]) == 1
    assert llm.parse_week(joined, 7) == good


def test_an_incomplete_week_is_asked_for_once_more(app, monkeypatch):
    calls = replies(monkeypatch, only_day_1(), calendar_week(), seconds=5)
    assert len(week()["days"]) == 7
    assert [round(c["deadline"]) for c in calls] == [45, 40]  # both tries together stay inside the promised 45 seconds


def test_it_stops_after_two_tries_and_never_makes_days_up(app, monkeypatch):
    calls = replies(monkeypatch, only_day_1(), only_day_1(), calendar_week())
    with pytest.raises(llm.LLMUnavailable):
        week()
    assert len(calls) == 2


def test_no_second_try_without_enough_time(app, monkeypatch):
    calls = replies(monkeypatch, only_day_1(), calendar_week(), seconds=26)
    with pytest.raises(llm.LLMUnavailable):
        week()
    assert len(calls) == 1


def test_an_unsafe_plan_is_not_tried_again(app, monkeypatch):
    calls = replies(monkeypatch, calendar_week(step_text="Take aspirin every day"), calendar_week())
    with pytest.raises(llm.UnsafeReply):
        week()
    assert len(calls) == 1


def test_a_misplaced_bracket_does_not_cost_the_week(app):
    """CHANGES.md #121: the mistake is from a real reply. The words must come back unchanged."""
    from app.services.llm_service import parse_week
    text = calendar_week()
    broken = re.sub(r'"\]\}(?=, \{"type")', '"}]}', text, count=1)
    with pytest.raises(ValueError):
        json.loads(broken)
    assert parse_week(broken, 7) == parse_week(text, 7)


def test_a_week_without_its_evening_is_still_refused(app):
    """CHANGES.md #121: the repair must not turn a reply with a missing part into a plan."""
    from app.services.llm_service import LLMUnavailable, parse_week
    week = json.loads(calendar_week())
    for day in week["days"]:
        day["blocks"]["afternoon"] += day["blocks"].pop("evening")
    broken = re.sub(r'"\]\}(?=, \{"type")', '"}]}', json.dumps(week))
    with app.app_context(), pytest.raises(LLMUnavailable):
        parse_week(broken, 7)
