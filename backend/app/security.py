"""Limits for sign-in, registration and AI requests, and sessions that were signed out (docs/security-audit.md).

Both are rows in security_events, so they also hold after a restart and with more than one server process.
"""
import hashlib
from datetime import UTC, datetime, timedelta

from flask import current_app, jsonify

from app import db
from app.models import SecurityEvent

WINDOW_MINUTES = 15


def _now():
    return datetime.now(UTC).replace(tzinfo=None)


def event_key(*parts):
    """A fingerprint, so the table holds no email or address."""
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()


def _delete(event_ids):
    # By primary key: deleting by key would also lock neighbouring rows and could block other sign-ins.
    if event_ids:
        SecurityEvent.query.filter(SecurityEvent.event_id.in_(event_ids)).delete(synchronize_session=False)
    db.session.commit()


def allow(*limits):
    """Count this attempt against each (key, most allowed). Returns the new rows, or None when one limit is passed.

    The attempt is saved before it is counted, so many requests at the same moment cannot all slip through.
    """
    events = [SecurityEvent(key=key, created_at=_now()) for key, _ in limits]
    db.session.add_all(events)
    db.session.commit()
    ids, since = [event.event_id for event in events], _now() - timedelta(minutes=WINDOW_MINUTES)
    counts = [SecurityEvent.query.filter(SecurityEvent.key == key, SecurityEvent.created_at > since).count() for key, _ in limits]
    if all(count <= most for count, (_, most) in zip(counts, limits)):
        return ids
    _delete(ids)  # a refused attempt does not make the wait longer
    return None


def forget(ids, *keys):
    """A correct sign-in: remove this attempt and the earlier mistakes under these keys. Also clears expired rows."""
    expired = _now() - timedelta(seconds=current_app.config["TOKEN_MAX_AGE_SECONDS"], hours=1)
    rows = (db.session.query(SecurityEvent.event_id)
            .filter(SecurityEvent.key.in_(keys) | (SecurityEvent.created_at < expired)).order_by(SecurityEvent.event_id).limit(1000))
    _delete(sorted({*ids, *(row.event_id for row in rows)}))


def too_many():
    response = jsonify(error="Too many attempts. Please wait 15 minutes and try again.")
    response.headers["Retry-After"] = WINDOW_MINUTES * 60
    return response, 429


def end_session(session_id):
    db.session.add(SecurityEvent(key=event_key("signed-out", session_id), created_at=_now()))


def is_ended(session_id):
    return db.session.query(SecurityEvent.query.filter_by(key=event_key("signed-out", session_id)).exists()).scalar()
