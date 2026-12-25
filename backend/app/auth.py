"""Token login (NFR04): signed tokens sent as `Authorization: Bearer <token>` (CHANGES.md #15)."""
import hashlib
import secrets
from functools import wraps

from flask import current_app, g, jsonify, request
from itsdangerous import BadSignature, URLSafeTimedSerializer

from app import db
from app.models import User, has_consent
from app.security import allow, event_key, is_ended, too_many


ACCEPT_PRIVACY = "Please read and accept the Privacy Notice."


def _serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="auth-token")


def _password_fingerprint(user):
    """Short value that changes when the password changes, so a reset ends old sessions."""
    return hashlib.sha256(user.password_hash.encode()).hexdigest()[:16]


def make_token(user):
    # sid: a number for this one login, so signing out ends it on the server too.
    return _serializer().dumps({"user_id": user.user_id, "pw": _password_fingerprint(user), "sid": secrets.token_hex(8)})


def login_required(role=None, ai=False):
    """Allow the request only for a logged-in, active user (and the given role, if any).

    ai=True: the request takes health answers or uses the AI. It needs an accepted Privacy Notice (CHANGES.md #109) and
    counts for the limit of this account.
    The user is loaded again on every request, so a deactivated account stops working at once.
    """
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            header = request.headers.get("Authorization", "")
            token = header.removeprefix("Bearer ").strip() if header.startswith("Bearer ") else ""
            try:
                data = _serializer().loads(token, max_age=current_app.config["TOKEN_MAX_AGE_SECONDS"])
            except BadSignature:  # also covers expired tokens (SignatureExpired)
                return jsonify(error="Please log in again."), 401

            user = db.session.get(User, data.get("user_id"))
            if (user is None or user.status != "active"
                    or data.get("pw") != _password_fingerprint(user)
                    or not data.get("sid") or is_ended(data["sid"])):
                return jsonify(error="Please log in again."), 401
            if role and user.role != role:
                return jsonify(error="You do not have permission to access this page."), 403

            if ai and not has_consent(user.user_id):
                return jsonify(error=ACCEPT_PRIVACY), 403
            if ai and not allow((event_key("ai", user.user_id), current_app.config["AI_REQUESTS_PER_15_MINUTES"])):
                return too_many()

            g.user, g.session_id = user, data["sid"]
            return view(*args, **kwargs)
        return wrapper
    return decorator
