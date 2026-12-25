"""Server for online user testing: the built website and the API on one address, with its own database (docs/uat-online.md).

    venv\\Scripts\\python uat.py setup    once: make the UAT database, its limited MySQL account and an administrator
    venv\\Scripts\\python uat.py          start it on http://localhost:8080 (run `npm run build` in frontend first)

It listens on this computer only. Other people can reach it only while a tunnel is open.
"""
import secrets
import sys
from pathlib import Path

import pymysql
from dotenv import dotenv_values
from flask import Flask, abort, send_from_directory
from sqlalchemy.engine import make_url
from werkzeug.security import generate_password_hash

from app import create_app, db
from app.models import User
from app.validation import password_problem
from config import Config

DATABASE = "cardioxplain_uat_db"
DB_USER = "cardioxplain_uat"
SECRETS = Path(__file__).parent / ".env.uat"  # git-ignored
DIST = Path(__file__).parent.parent / "frontend" / "dist"
AI_CALLS_PER_DAY = 500  # for everyone together, so strangers cannot use up the DeepSeek credit
HEADERS = {
    # model-viewer (the 3D heart) needs WebAssembly, blob: and inline styles. Nothing is loaded from another website.
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                               "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; "
                               "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",  # not in search engines
}


def website(api, dist=DIST):
    """One WSGI app: /api goes to the API, everything else to the built React files."""
    pages = Flask(__name__, static_folder=None)

    @pages.get("/", defaults={"path": ""})
    @pages.get("/<path:path>")
    def page(path):
        if path and "." in path.rsplit("/", 1)[-1]:
            return send_from_directory(dist, path)  # refuses paths outside dist
        if not (Path(dist) / "index.html").is_file():
            abort(404)
        return send_from_directory(dist, "index.html", max_age=0)  # React shows the right page

    def serve(environ, start_response):
        def with_headers(status, headers, exc_info=None):
            kept = [(name, value) for name, value in headers if name not in HEADERS]
            return start_response(status, kept + list(HEADERS.items()), exc_info)
        path = environ.get("PATH_INFO", "")
        return (api if path.startswith("/api/") else pages)(environ, with_headers)

    return serve


def new_password():
    while password_problem(password := secrets.token_urlsafe(18)):
        pass
    return password


def make_app(url, secret_key):
    return create_app({"SQLALCHEMY_DATABASE_URI": url, "SECRET_KEY": secret_key, "TRUSTED_PROXIES": 1,
                       "AI_CALLS_PER_DAY": AI_CALLS_PER_DAY})


def setup():
    root = make_url(Config.SQLALCHEMY_DATABASE_URI)
    server = pymysql.connect(host=root.host or "localhost", port=root.port or 3306, user=root.username, password=root.password or "")
    with server.cursor() as cursor:
        cursor.execute("SHOW DATABASES LIKE %s", (DATABASE,))
        if cursor.fetchone() or SECRETS.exists():
            sys.exit(f"{DATABASE} or {SECRETS.name} already exists. Nothing was changed, so no tester results are lost.")
        db_password, secret_key, admin_password = new_password(), secrets.token_hex(32), new_password()
        cursor.execute(f"CREATE DATABASE {DATABASE} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
        cursor.execute(f"CREATE USER '{DB_USER}'@'localhost' IDENTIFIED BY %s", (db_password,))
        cursor.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {DATABASE}.* TO '{DB_USER}'@'localhost'")
    server.close()
    limited = root.set(database=DATABASE, username=DB_USER, password=db_password).render_as_string(hide_password=False)
    SECRETS.write_text(f"UAT_DATABASE_URL={limited}\nUAT_SECRET_KEY={secret_key}\n"
                       f"UAT_ADMIN_EMAIL=admin@uat.test\nUAT_ADMIN_PASSWORD={admin_password}\n", encoding="utf-8")
    # The tables are made with the full account: the limited one can only read and write rows.
    with make_app(root.set(database=DATABASE).render_as_string(hide_password=False), secret_key).app_context():
        db.create_all()
        db.session.add(User(full_name="UAT Administrator", email="admin@uat.test", role="admin", status="active",
                            password_hash=generate_password_hash(admin_password)))
        db.session.commit()
    print(f"Ready. The administrator email and password are in backend/{SECRETS.name}. Do not send that file to anyone.")


def main():
    from waitress import serve
    values = dotenv_values(SECRETS)
    if not values.get("UAT_DATABASE_URL"):
        sys.exit("Run `uat.py setup` first.")
    if not (DIST / "index.html").is_file():
        sys.exit("Run `npm run build` in frontend first.")
    app = make_app(values["UAT_DATABASE_URL"], values["UAT_SECRET_KEY"])
    print("CardioXplain UAT: http://localhost:8080 (Ctrl+C stops it)")
    # ProxyFix in create_app reads the tester's address from X-Forwarded-For, so waitress must not remove it.
    serve(website(app), listen="127.0.0.1:8080", threads=16, clear_untrusted_proxy_headers=False, ident=None)


if __name__ == "__main__":
    setup() if sys.argv[1:] == ["setup"] else main()
