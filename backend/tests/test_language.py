"""Bahasa Melayu support (CHANGES.md #93)."""
import ast
import json
from pathlib import Path

import pytest

from app.models import HealthPlan, LlmNarrative
from app.services import llm_service
from app.services.llm_service import (DISCLAIMER, DISCLAIMER_MS, LLMUnavailable, health_week, is_safe, navigator_reply,
                                      simulation_narrative, translate_text, translate_week)
from app.validation import FLAG_LABELS, LIFESTYLE_AMOUNTS, RANGE_MESSAGES
from ml.features import FORM_RANGES
from tests.conftest import calendar_week

ROOT = Path(__file__).resolve().parents[2]
MS = {"Accept-Language": "ms"}


def predict(client, headers, valid_input, **more):
    return client.post("/api/predict", json=valid_input, headers={**headers, **more}).get_json()


def translated(prefix="MS "):
    """An LLM that puts a prefix on every value it is asked to translate."""
    def reply(system, messages, **options):
        content = messages[0]["content"]
        if not options.get("long_reply"):
            return prefix + content
        return json.dumps({key: prefix + text for key, text in json.loads(content).items()})
    return reply


def test_every_server_message_has_a_malay_translation():
    known = (ROOT / "frontend/src/locales/ms.js").read_text(encoding="utf-8")
    messages = {DISCLAIMER}
    for path in [*(ROOT / "backend/app/routes").glob("*.py"), ROOT / "backend/app/validation.py",
                 ROOT / "backend/app/auth.py", ROOT / "backend/app/__init__.py"]:
        tree = ast.parse(path.read_text(encoding="utf-8"))
        docs = {id(node.value) for node in ast.walk(tree) if isinstance(node, ast.Expr)}
        parts = {id(value) for node in ast.walk(tree) if isinstance(node, ast.JoinedStr) for value in node.values}
        messages |= {node.value for node in ast.walk(tree) if isinstance(node, ast.Constant) and isinstance(node.value, str)
                     and id(node) not in docs | parts and node.value[:1].isupper() and node.value.endswith(".")
                     and "{" not in node.value}
    messages |= {text.format(low=FORM_RANGES[name][0], high=FORM_RANGES[name][1]) for name, text in RANGE_MESSAGES.items()}
    for low, high, label, flag, _ in LIFESTYLE_AMOUNTS.values():
        messages |= {f"{label} must be between {low} and {high}.", f"{FLAG_LABELS[flag]} does not match {label}.",
                     f"This assessment uses amounts. Change {label} instead."}
    assert len(messages) > 45
    missing = [m for m in messages if json.dumps(m) + ":" not in known]
    # Only seen in the terminal: SECRET_KEY and the create-admin command.
    assert [m for m in missing if "SECRET_KEY" not in m and "tables created" not in m] == []
    assert DISCLAIMER_MS in known  # the page hides its own disclaimer when the text already ends with it


@pytest.mark.parametrize("text", [
    "Anda telah didiagnosis dengan masalah jantung.", "Anda menghidap penyakit jantung.",
    "anda mempunyai penyakit kardiovaskular", "Saya akan preskripsikan ubat.", "Ambil dos ubat ini.", "Ambil 20 miligram sehari."])
def test_unsafe_malay_is_blocked(text):
    assert not is_safe(text)


def test_normal_malay_is_allowed():
    assert is_safe("Anda berada dalam kategori risiko Tinggi untuk penyakit kardiovaskular. Kurangkan garam dan "
                   "berjalan pantas 30 minit sehari. Sila berunding dengan profesional kesihatan.")


def test_prediction_is_written_and_saved_in_the_chosen_language(client, user_headers, fake_llm, valid_input):
    result = predict(client, user_headers, valid_input, **MS)
    assert result["narrative"]["language"] == "ms"
    assert "Malaysian Bahasa Melayu" in fake_llm.calls[-1]["system"]
    assert LlmNarrative.query.one().texts == {"ms": fake_llm.reply}
    predict(client, user_headers, valid_input)
    assert "Bahasa Melayu" not in fake_llm.calls[-1]["system"]


def test_malay_ready_made_texts(client, user_headers, fake_llm, valid_input):
    fake_llm.fail = True
    text = predict(client, user_headers, {**valid_input, "cholesterol": "unknown"}, **MS)["narrative"]["text"]
    assert text.startswith("Anggaran risiko kardiovaskular anda ialah") and DISCLAIMER_MS in text and "nilai lazim" in text
    before, after = {"risk_score": .72, "risk_category": "High"}, {"risk_score": .69, "risk_category": "Moderate"}
    text, _ = simulation_narrative(before, after, {"drinks_per_week": (2, 4)}, -3.0, "ms")
    assert "Sederhana (69.0%)" in text and "3.0 mata peratusan lebih rendah" in text and "Perubahan alkohol" in text


def test_navigator_language(fake_llm):
    navigator_reply([{"role": "user", "content": "Hai"}], lang="ms")
    navigator_reply([{"role": "user", "content": "Hai"}])
    assert "Bahasa Melayu" in fake_llm.calls[0]["system"] and "always reply in English" in fake_llm.calls[1]["system"]


def test_saved_explanation_is_translated_once(client, user_headers, fake_llm, valid_input, monkeypatch):
    result = predict(client, user_headers, valid_input)
    url = f"/api/history/{result['prediction_id']}"
    assert client.get(url, headers={**user_headers, **MS}).get_json()["narrative"]["language"] == "en"
    monkeypatch.setattr(llm_service, "chat", translated())
    first = client.post(url + "/translate", headers={**user_headers, **MS}).get_json()["narrative"]
    assert first == {"text": "MS " + result["narrative"]["text"], "language": "ms"}
    monkeypatch.setattr(llm_service, "chat", fake_llm)
    calls = len(fake_llm.calls)
    assert client.post(url + "/translate", headers={**user_headers, **MS}).get_json()["narrative"] == first
    assert client.get(url, headers=user_headers).get_json()["narrative"]["text"] == result["narrative"]["text"]
    assert len(fake_llm.calls) == calls


def test_old_explanation_and_failed_translation(client, user_headers, fake_llm, valid_input, make_user):
    from app import db
    from tests.conftest import _headers_for
    result = predict(client, user_headers, valid_input)
    LlmNarrative.query.one().texts = None  # saved before CHANGES.md #93
    db.session.commit()
    url = f"/api/history/{result['prediction_id']}"
    assert client.get(url, headers=user_headers).get_json()["narrative"]["language"] == "en"
    fake_llm.fail = True
    assert client.post(url + "/translate", headers={**user_headers, **MS}).status_code == 503
    other = _headers_for(make_user("other@test.com"))
    assert client.post(url + "/translate", headers={**other, **MS}).status_code == 404


def test_a_translation_may_not_change_a_number(fake_llm):
    fake_llm.reply = "Risiko anda 68%."
    with pytest.raises(LLMUnavailable):
        translate_text("Your risk is 86%.", "ms")


def test_plan_week_keeps_its_shape_and_its_numbers(monkeypatch):
    week = llm_service.parse_week(calendar_week(), 7)

    def one_wrong(system, messages, **options):
        if "proofread" in system:
            return "{}"
        texts = json.loads(messages[0]["content"])
        return json.dumps({k: "Jalan 50 minit" if v == "15-minute brisk walk" else "MS " + v for k, v in texts.items()})
    monkeypatch.setattr(llm_service, "chat", one_wrong)
    result = translate_week(week, "ms")
    day = result["days"][0]["blocks"]
    assert day["afternoon"][0]["task"] == "15-minute brisk walk"  # 50 is not 15, so the original stays
    assert day["morning"][0]["task"] == "MS Morning water" and day["morning"][0]["type"] == "hydration"
    monkeypatch.setattr(llm_service, "chat", lambda *a, **k: "not json")
    with pytest.raises(LLMUnavailable):
        translate_week(week, "ms")


def test_plan_translation_is_saved_and_the_original_stays(client, user_headers, fake_llm, valid_input, monkeypatch):
    predict(client, user_headers, valid_input)
    fake_llm.reply = calendar_week()
    client.post("/api/action-plan", json={"length": 30}, headers=user_headers)
    malay = {**user_headers, **MS}
    assert client.get("/api/action-plan", headers=malay).get_json()["plan"]["calendar"]["weeks"][0]["language"] == "en"
    monkeypatch.setattr(llm_service, "chat", translated())
    assert client.post("/api/action-plan/translate", json={"week": 1}, headers=malay).status_code == 200
    week = client.get("/api/action-plan", headers=malay).get_json()["plan"]["calendar"]["weeks"][0]
    assert week["language"] == "ms" and week["theme"].startswith("MS ") and week["days"][0]["day"] == 1 and week["days"][0]["date"]
    assert client.get("/api/action-plan", headers=user_headers).get_json()["plan"]["calendar"]["weeks"][0]["theme"] == "Start gently"
    assert client.post("/api/action-plan/translate", json={"week": 9}, headers=malay).status_code == 404

    monkeypatch.setattr(llm_service, "chat", fake_llm)  # the next week is written in Malay from the start
    client.post("/api/action-plan/next-week", json={}, headers=malay)
    weeks = client.get("/api/action-plan", headers=malay).get_json()["plan"]["calendar"]["weeks"]
    assert [w["language"] for w in weeks] == ["ms", "ms"]
    client.post("/api/action-plan", json={"length": 7}, headers=user_headers)  # a new plan drops the old translation
    assert HealthPlan.query.one().translations is None


def test_malay_week_prompt(fake_llm):
    fake_llm.reply = calendar_week()
    v = {"smoke": 0, "alco": 0, "active": 0, "weight": 80, "bmi": 27, "activity_minutes": 0}
    health_week("Low", .2, [], v, 1, 1, 7, lang="ms")
    write, proofread = fake_llm.calls  # the plan, then its spelling
    assert "Keep the JSON keys" in write["messages"][0]["content"] and "proofread" in proofread["system"]


def test_malay_texts_are_not_steered_towards_brisk_walking(client, user_headers, fake_llm, valid_input):
    """CHANGES.md #121: the word list named only brisk walking, so the AI praised it to everybody."""
    assert "pantas" not in llm_service.MALAY_RULE
    assert "berjalan pantas" in llm_service.MALAY_TASKS and "only a brisk walk is 'berjalan pantas'" in llm_service._translator("ms")


@pytest.mark.parametrize("category, told", [("High", True), ("Low", False), (None, False)])
def test_the_chat_follows_the_exercise_rule_of_the_plan(fake_llm, category, told):
    llm_service.navigator_reply([{"role": "user", "content": "How do I lower my blood pressure?"}], category, None, (), "ms")
    assert ("only easy walking, never brisk walking" in fake_llm.calls[-1]["system"]) == told
