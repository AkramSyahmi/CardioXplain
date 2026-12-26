# CardioXplain

An XAI-driven web system for cardiovascular disease (CVD) risk assessment and monitoring.
Final Year Project (PSM), Bachelor of Computer Science (Software Engineering), UMPSA.

**Stack:** React (Vite) · Flask · MySQL · XGBoost · SHAP · LLM API

## Backend setup

Needs Python 3.14 and MySQL 8. Create an empty database once, in MySQL Workbench:

```sql
CREATE DATABASE cardioxplain_db CHARACTER SET utf8mb4;
```

```bash
cd backend
py -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env          # then fill in your values
flask --app run init-db         # creates the tables
flask --app run create-admin    # the first administrator (nobody can register as one)
python run.py
```

Open http://localhost:5000 — it should show "CardioXplain backend is running".

Tests: `pip install -r requirements-dev.txt`, then `python -m pytest`. They use their own database.
While changing code, put `FLASK_DEBUG=1` in `.env` so the server restarts by itself.

## Demonstration

`python demo.py reset`, then `python demo.py` instead of `python run.py`. It uses made-up people in a separate database. Steps, accounts and troubleshooting: `docs/demo-guide.md`.

## Upgrading an existing database

`flask --app run init-db` only creates missing tables; it does not add new columns to tables that
already exist. If your database was created before 25 Dec 2026, run the lines it does not have yet once in MySQL Workbench
(or simply drop `cardioxplain_db` and run `init-db` again):

```sql
USE cardioxplain_db;
ALTER TABLE predictions ADD COLUMN estimated_fields JSON NULL;          -- CHANGES.md #23
ALTER TABLE prediction_inputs ADD COLUMN cigarettes_per_day INT NULL;   -- CHANGES.md #24
ALTER TABLE prediction_inputs ADD COLUMN drinks_per_week INT NULL;
ALTER TABLE prediction_inputs ADD COLUMN activity_minutes INT NULL;
ALTER TABLE llm_narratives ADD COLUMN texts JSON NULL;                  -- CHANGES.md #93
ALTER TABLE health_plans ADD COLUMN translations JSON NULL;
ALTER TABLE health_plans MODIFY plan_text MEDIUMTEXT NOT NULL;          -- CHANGES.md #102
```

Then run `flask --app run init-db` once: it adds the new tables `security_events` (CHANGES.md #105) and `privacy_consents` (#109). Run it before starting the new version. Everyone has to sign in again, and general users must accept the Privacy Notice once. The notice changed on 26 Dec 2026, so they are asked once more.

When the text of the Privacy Notice changes, change its date in `backend/app/models.py` and `frontend/src/pages/PrivacyPage.jsx`. Then everyone is asked again, and the older records stay.

## Before putting it on a server

This project has only been run on a laptop. `docs/security-audit.md` lists what must be solved first. At least:

- Never set `FLASK_DEBUG=1` there, and use a new random `SECRET_KEY`.
- Use HTTPS and a production WSGI server instead of `python run.py`. Set `TRUSTED_PROXIES` when there is a proxy in front.
- Use a separate database account, not `root`:

```sql
CREATE USER 'cardioxplain'@'localhost' IDENTIFIED BY 'a-long-random-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON cardioxplain_db.* TO 'cardioxplain'@'localhost';
```

## Frontend setup

Needs Node.js 24. Start the backend first (it serves the API on port 5000).

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test         # run the frontend tests
```

Quick login while testing: copy `frontend/.env.local.example` to `frontend/.env.local` and fill in test accounts. The login page then shows one-click buttons during `npm run dev` only; they are removed from `npm run build`, and `.env.local` is never committed.

## Documentation

- `docs/technical-reference.md`: architecture, ERD, data dictionary, workflows and API
- `docs/requirements.md`: functional and non-functional requirements with status
- `docs/uat-online.md`: temporary address for online user testing
- `docs/phase-20-7-release-readiness.md`: latest regression, results and readiness (2026-12-26), with the Phase 20.8 addition
- `docs/evaluation-summary.md`: tests, model metrics, audits, limitations and deployment blockers
- `docs/report-update-list.md`: what must change in the FYP report
- `CHANGES.md`: every change from the proposal

## Dataset

Download `cardio_train.csv` from
https://www.kaggle.com/datasets/sulianova/cardiovascular-disease-dataset
and place it in `backend/ml/data/`.

To check the saved model against its saved results without training: `python ml\check_model.py`.

Optional, only to re-measure the smoking effect (CHANGES.md #29): place the Framingham Heart Study
teaching data as `backend/ml/data/framingham.csv` (Kaggle copy, licence not stated, so it is not
included) and run `venv\Scripts\python ml\framingham_smoking.py` from `backend`. The app only reads
the result in `backend/ml/output/framingham_smoking.json`.

> For educational purposes only. Not a medical diagnosis tool.

## Credits

- Health-factor icons (heart pulse, droplet, test tube, person, ruler, weight, cigarette, wine): Lucide, ISC License, https://lucide.dev (SVG paths copied into `frontend/src/components/Icon.jsx`).

- Smoking effect: estimated from the Framingham Heart Study teaching dataset (National Heart, Lung, and Blood Institute; Kaggle copy, licence not stated). The data is not redistributed; only two coefficients are used.

- 3D heart image: Microsoft Fluent Emoji (MIT License), https://github.com/microsoft/fluentui-emoji
- 3D anatomical heart on the login page (desktop): "Heart - animated anatomical 3d model" by assetfactory, Sketchfab Standard licence, https://sketchfab.com/3d-models/heart-animated-anatomical-3d-model-dedbab26bd27413eaf55148caaccc9f7 (textures resized, packed as one .glb). Shown with Google model-viewer (Apache-2.0).
- Font: Manrope (SIL Open Font License), installed with `@fontsource-variable/manrope`.
