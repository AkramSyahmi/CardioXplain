import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    LLM_API_KEY = os.getenv("LLM_API_KEY")
    LLM_BASE_URL = os.getenv("LLM_BASE_URL")
    LLM_MODEL = os.getenv("LLM_MODEL")
    LLM_TIMEOUT_SECONDS = 10  # NFR02
    LLM_PLAN_TIMEOUT_SECONDS = 45  # a full calendar week is a long reply (CHANGES.md #25)
    TOKEN_MAX_AGE_SECONDS = 8 * 3600  # login lasts 8 hours
    AI_REQUESTS_PER_15_MINUTES = 60  # for one account: every AI reply costs money
    AI_CALLS_PER_DAY = 0  # for all accounts together in 24 hours. 0: no limit (uat.py sets one)
    # An error message must not write a person's email, password hash or health values to the log.
    SQLALCHEMY_ENGINE_OPTIONS = {"hide_parameters": True}
    # How many proxies in front of the server are ours. 0: the X-Forwarded-For header is not trusted.
    TRUSTED_PROXIES = int(os.getenv("TRUSTED_PROXIES") or 0)
    MAX_CONTENT_LENGTH = 64 * 1024  # largest request body accepted (64 KB)
    FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
