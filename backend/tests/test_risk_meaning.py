"""The percentage is about now, not the future, and the plan knows which values are typical ones (CHANGES.md #96)."""
import pytest

from app import db
from app.models import LlmNarrative
from app.services.llm_service import is_forecast, navigator_reply
from tests.conftest import calendar_week

FORECASTS = [
    "You have an 86% chance of heart disease in the next 10 years.", "This is your 10\u2011year risk.",
    "The model found patterns that resemble those of people who later developed heart problems.",
    "About 15 out of 100 would be expected to develop cardiovascular disease.",
    "It estimates how likely someone with a similar profile is to develop cardiovascular disease.",
    "Risiko anda dalam tempoh 10 tahun ialah 86%.", "Anda berisiko pada masa hadapan.",
]


@pytest.mark.parametrize("text", FORECASTS)
def test_forecast_wording_is_found(text):
    assert is_forecast(text)


@pytest.mark.parametrize("text", [
    "The model estimates an 86% chance that cardiovascular disease is present now. Your age (52 years) had a small effect.",
    "You smoke 10 cigarettes a day. Please consult a healthcare professional, who can help you develop a plan.",
    "Model menganggarkan 86% kemungkinan penyakit kardiovaskular wujud sekarang. Umur anda 52 tahun."])
def test_correct_wording_is_kept(text):
    assert not is_forecast(text)


def test_every_prompt_says_the_percentage_is_not_a_forecast(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", json=valid_input, headers=user_headers)
    navigator_reply([{"role": "user", "content": "What does my result mean?"}], "High")
    client.post("/api/simulation", json={"weight": 60}, headers=user_headers)
    fake_llm.reply = calendar_week()
    client.post("/api/action-plan", json={"length": 7}, headers=user_headers)
    assert len(fake_llm.calls) == 4
    assert all("no time period" in call["system"] for call in fake_llm.calls)


def test_a_forecast_from_the_ai_is_replaced(client, user_headers, fake_llm, valid_input):
    fake_llm.reply = FORECASTS[0]
    text = client.post("/api/predict", json=valid_input, headers=user_headers).get_json()["narrative"]["text"]
    assert text.startswith("Your predicted cardiovascular risk is")


def test_an_old_forecast_is_not_shown_and_the_record_stays(client, user_headers, fake_llm, valid_input):
    prediction_id = client.post("/api/predict", json=valid_input, headers=user_headers).get_json()["prediction_id"]
    saved = LlmNarrative.query.one()
    saved.narrative_text, saved.texts = FORECASTS[2], None
    db.session.commit()
    url = f"/api/history/{prediction_id}"
    assert client.get(url, headers=user_headers).get_json()["narrative"]["text"].startswith("Your predicted")
    malay = client.get(url, headers={**user_headers, "Accept-Language": "ms"}).get_json()["narrative"]
    assert malay["language"] == "ms" and malay["text"].startswith("Anggaran risiko")
    assert LlmNarrative.query.one().narrative_text == FORECASTS[2]


def test_plan_is_told_which_values_are_typical(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", json={**valid_input, "ap_hi": "unknown", "ap_lo": "unknown", "cholesterol": "unknown"},
                headers=user_headers)
    fake_llm.reply = calendar_week()
    client.post("/api/action-plan", json={"length": 30}, headers=user_headers)
    prompt = fake_llm.calls[-1]["messages"][-1]["content"]
    assert "typical values were assumed: systolic blood pressure, diastolic blood pressure, cholesterol level" in prompt
    assert "get them checked at a clinic" in prompt
    client.post("/api/action-plan/next-week", json={}, headers=user_headers)
    prompt = fake_llm.calls[-1]["messages"][-1]["content"]
    assert "typical values were assumed" in prompt and "get them checked at a clinic" not in prompt  # asked once


def test_plan_with_only_real_values_says_nothing_about_typical_ones(client, user_headers, fake_llm, valid_input):
    client.post("/api/predict", json=valid_input, headers=user_headers)
    fake_llm.reply = calendar_week()
    client.post("/api/action-plan", json={"length": 7}, headers=user_headers)
    assert "assumed" not in fake_llm.calls[-1]["messages"][-1]["content"]
