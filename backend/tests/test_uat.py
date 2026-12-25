"""The server for online user testing (uat.py) and the daily AI limit."""
import re
from types import SimpleNamespace

import pytest

import uat
from app import db
from app.models import SystemLog, log_event
from app.services import llm_service


@pytest.fixture
def site(app, tmp_path):
    (tmp_path / "index.html").write_text("<title>CardioXplain</title>")
    (tmp_path / "app.js").write_text("1")
    (tmp_path.parent / "secret.txt").write_text("secret")
    from werkzeug.test import Client
    return Client(uat.website(app, tmp_path))


def test_pages_files_and_api_come_from_one_address(site):
    assert "CardioXplain" in site.get("/").text
    assert "CardioXplain" in site.get("/history").text  # a page of the React app, also after a reload
    assert site.get("/app.js").text == "1"
    assert site.get("/missing.js").status_code == 404
    assert site.get("/api/auth/me").status_code == 401
    assert site.get("/api/nothing").get_json() == {"error": "Not found."}


@pytest.mark.parametrize("path", ["/../secret.txt", "/%2e%2e/secret.txt", "/..%5csecret.txt"])
def test_files_outside_the_website_are_not_served(site, path):
    assert "secret" not in site.get(path).text


@pytest.mark.parametrize("path", ["/", "/app.js", "/api/auth/me"])
def test_every_reply_has_the_security_headers(site, path):
    headers = site.get(path).headers
    assert "script-src 'self'" in headers["Content-Security-Policy"]
    assert headers["X-Frame-Options"] == "DENY"
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["X-Robots-Tag"] == "noindex"


def test_passwords_made_for_uat_follow_the_rule():
    from app.validation import password_problem
    made = {uat.new_password() for _ in range(50)}
    assert len(made) == 50
    assert all(password_problem(p) is None and re.fullmatch(r"[\w-]{20,}", p) for p in made)


@pytest.fixture
def answered(monkeypatch):
    calls = []

    def create(**_kwargs):
        calls.append(1)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="Hello"))])
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(llm_service, "OpenAI", lambda **_kwargs: client)
    return calls


def ask():
    return llm_service.chat("system", [{"role": "user", "content": "Hi"}])


def test_the_daily_ai_limit_stops_paid_calls(app, answered, monkeypatch):
    monkeypatch.setitem(app.config, "AI_CALLS_PER_DAY", 2)
    ask(), ask()
    with pytest.raises(llm_service.LLMUnavailable):
        ask()
    assert len(answered) == 2


def test_calls_of_yesterday_do_not_count(app, answered, monkeypatch):
    from datetime import datetime, timedelta
    monkeypatch.setitem(app.config, "AI_CALLS_PER_DAY", 1)
    db.session.add(SystemLog(action="LLM_CALL", description="success", timestamp=datetime.now() - timedelta(hours=25)))
    db.session.commit()
    assert ask() == "Hello"


def test_there_is_no_daily_limit_unless_it_is_set(app, answered):
    for _ in range(3):
        log_event("LLM_CALL", "success")
    assert app.config["AI_CALLS_PER_DAY"] == 0
    assert ask() == "Hello"
