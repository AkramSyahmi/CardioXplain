# Technical reference

Date: 2026-12-25, code at commit `170734c`. Updated on 2026-12-26 for Phase 20.1 to 20.7. This describes the system as it is built. It was written from the source code, the live MySQL schema, the saved model files and the audit reports. Use it for the final FYP report and EV2.

CardioXplain is an educational tool. It is not clinically validated, and nothing here claims legal compliance.

Other documents: [requirements](requirements.md), [evaluation summary](evaluation-summary.md), [report update list](report-update-list.md).

## 1. Architecture

| Part | Technology | Job |
|---|---|---|
| Website | React 19.3, Vite 8, React Router 8, plain CSS | Pages for general users and administrators, English and Bahasa Melayu |
| Server | Flask 3.1 (Python 3.14), SQLAlchemy | 23 API endpoints, validation, access control |
| Database | MySQL 8.0 | 9 tables |
| Model | XGBoost 3.2, SHAP 0.52 | Score and explanation, both run inside the Flask server |
| AI text | DeepSeek (`deepseek-chat`), called with the `openai` library | Explanations, plans, chat replies and translations |

The score never depends on the AI. XGBoost and the smoking adjustment give the score first. DeepSeek only writes text about it.

| Folder | Content |
|---|---|
| `backend/app/routes` | One file per feature: auth, predict, simulation, history, navigator, action_plan, admin |
| `backend/app/services` | `ml_service` (score), `shap_service` (explanation), `llm_service` (AI), `ai_safety` (checks on AI text) |
| `backend/app` | `auth.py` (access checks), `security.py` (limits, ended sessions), `validation.py`, `models.py` (tables) |
| `backend/ml` | Training, model check, Framingham script, saved results in `output/` |
| `frontend/src` | `pages`, `components`, `styles`, `locales/ms.js` (Malay texts), `i18n.jsx`, `auth.jsx`, `api.js` |

## 2. Entity relationship diagram

Updated figure: `RUBRIC/diagrams/figure-3.22-erd-v2.png` (and `.svg`), drawn from the live schema.

```mermaid
erDiagram
    users ||--o{ predictions : makes
    users ||--o{ privacy_consents : accepts
    users |o--o{ system_logs : causes
    predictions ||--|| prediction_inputs : has
    predictions ||--o| shap_explanations : has
    predictions ||--o| llm_narratives : has
    predictions ||--o| health_plans : has
    security_events {
        varchar key "not linked to another table"
    }
```

| Parent | Child | Relationship | Foreign key | Description |
|---|---|---|---|---|
| users | predictions | One to zero or many | predictions.user_id | A user can make many assessments |
| users | privacy_consents | One to zero or many | privacy_consents.user_id | One row for each version of the Privacy Notice that the user accepted |
| users | system_logs | Zero or one to zero or many | system_logs.user_id (can be empty) | An event can have no user, for example an AI call or a wrong password for an unknown email |
| predictions | prediction_inputs | One to one | prediction_inputs.prediction_id | The answers used for the prediction. The program always saves both together |
| predictions | shap_explanations | One to zero or one | shap_explanations.prediction_id | Missing only when SHAP failed |
| predictions | llm_narratives | One to one | llm_narratives.prediction_id | The AI text, or the ready-made text when the AI failed |
| predictions | health_plans | One to zero or one | health_plans.prediction_id | Exists after the user generates a plan. A new plan replaces the old one |

`security_events` stands alone on purpose. It holds only a fingerprint (SHA-256), so it has no foreign key.

## 3. Data dictionary

PK = primary key, FK = foreign key. All keys are signed `INT` with auto increment. "Required" means NOT NULL. A default marked *(app)* is set by the program, not by the database.

### 3.1 users

| Column | Type | Rules | Description |
|---|---|---|---|
| user_id | INT | PK | |
| full_name | VARCHAR(100) | Required | |
| email | VARCHAR(150) | Required, unique | Used to sign in |
| password_hash | VARCHAR(255) | Required | scrypt hash, never the password |
| role | ENUM('admin','general_user') | Required, default general_user *(app)* | |
| status | ENUM('active','inactive') | Required, default active *(app)* | An inactive user cannot sign in |
| created_at | DATETIME | Default current time | |

### 3.2 predictions

| Column | Type | Rules | Description |
|---|---|---|---|
| prediction_id | INT | PK | |
| user_id | INT | FK users, required | |
| risk_score | FLOAT | Required, 0 to 1 | Probability with the smoking adjustment, 4 decimals |
| risk_category | ENUM('Low','Moderate','High') | Required | Below 0.40, 0.40 to below 0.70, 0.70 and above |
| prediction_date | DATETIME | Default current time | |
| estimated_fields | JSON | Optional | Inputs answered with "I don't know", for example `["ap_hi","ap_lo"]` |

### 3.3 prediction_inputs

| Column | Type | Rules | Description |
|---|---|---|---|
| input_id | INT | PK | |
| prediction_id | INT | FK predictions, required, unique | |
| age | INT | Required, 1 to 120 | The form accepts 18 to 100. The model was trained on ages 30 to 65 |
| gender | ENUM('male','female') | Required | |
| height | FLOAT | Required, 50 to 250 | cm. The form accepts 120 to 250 |
| weight | FLOAT | Required, 20 to 300 | kg |
| bmi | FLOAT | Required | Calculated by the server |
| ap_hi | INT | Required, 60 to 300 | Systolic blood pressure, mmHg |
| ap_lo | INT | Required, 40 to 200 | Diastolic blood pressure, mmHg. The server also checks that it is not above systolic |
| cholesterol | INT | Required, 1 to 3 | 1 normal, 2 above normal, 3 well above normal |
| gluc | INT | Required, 1 to 3 | Glucose, same levels |
| smoke | TINYINT(1) | Required | 1 when cigarettes per day is more than 0 |
| alco | TINYINT(1) | Required | 1 when drinks per week is more than 0 |
| active | TINYINT(1) | Required | 1 when exercise is 150 minutes a week or more |
| cigarettes_per_day | INT | Optional | 0 to 100. Empty for old Yes/No assessments |
| drinks_per_week | INT | Optional | 0 to 100 |
| activity_minutes | INT | Optional | 0 to 3000 minutes a week |

### 3.4 shap_explanations

| Column | Type | Rules | Description |
|---|---|---|---|
| shap_id | INT | PK | |
| prediction_id | INT | FK predictions, required, unique | |
| feature_1, feature_2, feature_3 | VARCHAR(100) | Required | The three factors with the largest effect |
| shap_value_1, shap_value_2, shap_value_3 | FLOAT | Required | Their effects, as a change in probability |
| all_shap_values | JSON | Required | All 12 factors with value and effect, largest first |

### 3.5 llm_narratives

| Column | Type | Rules | Description |
|---|---|---|---|
| narrative_id | INT | PK | |
| prediction_id | INT | FK predictions, required, unique | |
| narrative_text | TEXT | Required | The first explanation |
| generated_at | DATETIME | Required, default current time | |
| texts | JSON | Optional | The explanation by language, `{"en": ..., "ms": ...}` |

### 3.6 health_plans

| Column | Type | Rules | Description |
|---|---|---|---|
| plan_id | INT | PK | |
| prediction_id | INT | FK predictions, required, unique | |
| plan_text | MEDIUMTEXT | Required | The calendar as JSON. It was `TEXT`, which was too small for a 30-day plan |
| generated_at | DATETIME | Required, default current time | |
| translations | JSON | Optional | Translated weeks |

### 3.7 system_logs

| Column | Type | Rules | Description |
|---|---|---|---|
| log_id | INT | PK | |
| user_id | INT | FK users, optional | |
| action | VARCHAR(100) | Required | See below |
| description | TEXT | Optional | Short text with account and result numbers. No health values, chat text or passwords |
| timestamp | DATETIME | Required, default current time | |

Actions: `REGISTER`, `LOGIN`, `LOGIN_FAILED`, `PRIVACY_ACCEPTED`, `PREDICT`, `SIMULATE`, `NAVIGATOR`, `HEALTH_PLAN`, `LLM_CALL`, `LLM_UNSAFE`, `LLM_UNGROUNDED`, `LLM_BAD_PLAN`, `CREATE_USER`, `CREATE_ADMIN`, `CHANGE_ROLE`, `ACTIVATE_USER`, `DEACTIVATE_USER`, `RESET_PASSWORD`.

### 3.8 security_events (new)

| Column | Type | Rules | Description |
|---|---|---|---|
| event_id | INT | PK | |
| key | VARCHAR(64) | Required, indexed | SHA-256 fingerprint of what is counted, for example an account with an address, or of an ended session |
| created_at | DATETIME | Required, indexed | UTC, set by the program |

It is used for the attempt limits and for sessions that were signed out. Old rows are cleared when someone signs in.

### 3.9 privacy_consents (new)

| Column | Type | Rules | Description |
|---|---|---|---|
| consent_id | INT | PK | |
| user_id | INT | FK users, required | Unique together with `version` |
| version | VARCHAR(20) | Required | Version of the notice, now `2026-12-26` |
| accepted_at | DATETIME | Required, default current time | First time this version was accepted |

Rows are only added. The program never changes or removes them.

### 3.10 Columns changed since the first design

| Table | Change | CHANGES.md |
|---|---|---|
| shap_explanations | `all_shap_values` added | #7 |
| predictions | `estimated_fields` added | #23 |
| prediction_inputs | `cigarettes_per_day`, `drinks_per_week`, `activity_minutes` added | #24 |
| llm_narratives | `texts` added | #93 |
| health_plans | `translations` added | #93 |
| health_plans | `plan_text` from TEXT to MEDIUMTEXT | #102 |
| security_events | New table | #105 |
| privacy_consents | New table | #109 |

## 4. Workflows

### 4.1 Registration and sign-in

1. The visitor enters a name, email and password, and ticks the Privacy Notice box. The password needs 8 characters with an uppercase letter, a lowercase letter and a number.
2. The server creates the account and the consent record together. A public registration always becomes a general user.
3. At sign-in, a wrong password and an unknown email give the same message. An inactive account gets its own message, but only after the right password.
4. The server returns a signed token that is valid for 8 hours. The browser sends it in the `Authorization` header.
5. Signing out ends this session on the server, so a copied token stops working.

Limits in 15 minutes: 5 wrong passwords for one account from one address, 50 wrong passwords from one address, and 30 registrations from one address.

The first administrator is made with `flask --app run create-admin`. Later ones are made by an administrator.

### 4.2 Access check for each request

| Order | Check | Answer when it fails |
|---|---|---|
| 1 | Valid token, active account, unchanged password, session not ended | 401 |
| 2 | Right role | 403 |
| 3 | Current Privacy Notice accepted (only for health input and AI requests) | 403 |
| 4 | Not more than 60 AI requests per account in 15 minutes | 429 |

Data of another person gives 404 or an empty list.

### 4.3 Privacy consent

1. A person who registers accepts the notice in the form.
2. Accounts made by an administrator, older accounts, and everyone after a new version see the notice in place of the user pages.
3. "Accept and Continue" works only after the box is ticked. "Decline and Sign Out" ends the session and records nothing.
4. After accepting, the server saves the version and the time. An old version is refused (409). Accepting twice keeps the first record.
5. Until then the server refuses all seven requests that take health information or use the AI.

Administrators are not asked, because they cannot enter health information or use the AI. There is no button to withdraw consent.

### 4.4 Prediction

1. The user enters 11 answers. BMI is calculated.
2. "I don't know" is replaced by typical values: blood pressure 120/80, cholesterol normal, glucose normal. The result is marked as estimated.
3. The amounts are changed to Yes or No for the model: more than 0 cigarettes, more than 0 drinks, at least 150 minutes of exercise.
4. The server checks every value.
5. XGBoost gives a probability from 12 features.
6. The smoking adjustment is added to the log-odds: 0.02032 for each cigarette a day (at most 40 are counted). Old Yes/No smokers get 0.40115.
7. The category is Low below 0.40, Moderate from 0.40, and High from 0.70. The page rounds the percentage down, so it always fits the category.
8. SHAP and the explanation are made, and everything is saved together. If SHAP fails, the score is still saved.

The estimate means "cardiovascular disease is present now, according to the model". It is not a 10-year risk.

### 4.5 Explainability (SHAP)

- `TreeExplainer` with 100 background rows from the training data, in probability mode.
- The baseline is 0.4678 (46.8%). Baseline plus all 12 effects equals the score.
- The smoking row includes the smoking adjustment, so the sum stays correct.
- The page first shows up to 3 factors that raise and 3 that lower the estimate, on one scale (`FactorExplanation.jsx`). An effect that rounds to 0.0 points is left out.
- "Explore detailed AI explanation" opens the full chart (`ShapLedger.jsx`): the baseline, all 12 factors and the final estimate. The three largest factors go to the AI.
- SHAP shows how the model used each answer. It does not show causes.

### 4.6 What-If simulation

1. The user can change only cigarettes, drinks, exercise and weight. Age, height, blood pressure, cholesterol and glucose stay fixed.
2. The original and the changed values are both calculated with the current model. An older saved score is shown separately when it is different.
3. The page shows both estimates, their difference, SHAP for the changed values and an AI explanation.
4. The explanation says which changes the model cannot see, for example from 10 to 5 drinks, because both are "Yes".
5. The simulation is not saved. Only the event is logged. When the score stays the same, `narrative.unchanged_reasons` gives the reason for each changed value, from fixed sentences and not from the AI.
6. Both scores are shown with one decimal, rounded down (`shown_percent`). The difference is taken from those two shown numbers, and the AI text must match them. The full scores are also in the answer (`risk_score`).
7. A health plan never uses the values that were tried. The reply lists the healthier habits among them that fit the assessment (`plan_focus`), and the user may tick them on the plan page.

It shows how the model reacts, not what would happen in real life.

### 4.7 AI texts

| Feature | Sent to DeepSeek | If the AI fails |
|---|---|---|
| Explanation | Estimate, category, three main factors with values, habits, and an age outside the training data | A ready-made text |
| What-If text | Both estimates and the changed values | A ready-made text |
| Health Action Plan | Estimate, category, factors, habits, weight, BMI, and measured blood pressure, all from the saved assessment. Also the focus the user ticked, without numbers | A message with *Try Again* |
| Care Navigator | The question, the last 10 messages, category and three factors | A message. Emergency and crisis answers still appear |
| Translation | The saved text or plan week | The original language stays |
| Spelling check (Malay plans only) | The texts of the plan week that was just written or translated. No health values are added | The week stays as it was written |

Name, email, account number and password are never sent. Emails, MyKad numbers and Malaysian mobile numbers are removed from chat questions first. Names and addresses typed in the chat cannot be recognised.

**Time limits:** 10 seconds for short texts, 45 seconds for a plan week. An incomplete plan week is asked for once more when at least 20 seconds are left. One known bracket mistake in the AI's JSON is repaired first (`STEPS_NOT_CLOSED`), and the week must still pass every check.

**Checks on every AI text:**

1. Rules in the prompt: educational only, no diagnosis, no medicine advice, no forecast.
2. A safety filter for known unsafe wording in English and Malay.
3. For explanations and What-If: the text must not sound like a forecast, and its numbers and category must match the result.
4. For translations: every number must stay the same.
5. The system itself adds fixed warnings for a very high or low blood pressure and for underweight.

A question about suicide gets a fixed answer with help lines and is not sent to the AI. Emergency symptoms always get the 999 message.

**Health Action Plan:** 7 days, or 30 days built one week at a time. Every day has morning, afternoon and evening tasks. The server adds the dates. A focus is only a preference: the safety rules come after it in the prompt, and it is left out when it does not fit the assessment (`possible_focus` in `llm_service.py`). A plan that an older version made from simulated values has `from_simulation` and a note on the page. There is one plan per prediction, and the ticks are kept in the browser only.

**Plan tasks:** each task has `type`, `task` (short title), `steps` and sometimes `caution`. The amounts belong in the steps. `add_safeguards` in `llm_service.py` adds fixed warnings after the AI has answered, so they do not depend on the AI. It runs again each time a plan is shown, with the facts of its saved assessment. So older, later and translated weeks have the same warnings. The saved text does not change. In a plan from before `caution` existed, steps with a safety word start open.

**Malay plans:** `MALAY_TASKS` in the prompt asks for natural Malay instructions. `_proofread` then sends all texts of the week to the AI once more and gets back only the corrected ones (mostly 0.5 to 2 seconds, once 9). `_same_message` refuses a correction with another number, another intensity, a lost "jangan" or "doktor", or a much longer text. The full stops stay as they were. `SMOKE_ONE` finds a title or step that tells the user to smoke. Such a step is removed. When the title is the problem, or no other step is left, the whole task becomes "Skip one cigarette today". Limits such as "Smoke no more than 5 cigarettes" stay. A failure keeps the week as it was written. Translated weeks go through the same check, and a translation that turns an easy walk into a brisk one is refused.

**Limits used for safety texts.** They choose a warning. They do not change the score.

| Limit | Used for | Reason and source |
|---|---|---|
| Blood pressure over 180 and/or 120 | "Contact a doctor soon", easy exercise only | [American Heart Association, 2025 guideline](https://professional.heart.org/en/science-news/2025-high-blood-pressure-guideline/top-things-to-know): severe hypertension is over 180/120 mmHg |
| BMI under 18.5 | No weight-loss advice, easy exercise only | [World Health Organization](https://apps.who.int/nutrition/landscape/help.aspx?helpid=420): underweight in adults |
| 150 minutes of exercise a week | "Active" Yes or No for the model | [World Health Organization](https://www.who.int/news-room/fact-sheets/detail/physical-activity): at least 150 minutes of moderate activity |
| Age over 65 | Easy exercise only | This project's choice: the end of the training ages. Not a clinical limit |
| 35 drinks a week | "Do not stop suddenly" | This project's choice. [NICE CG100](https://www.nice.org.uk/guidance/cg100/chapter/Recommendations) says that a sudden stop can cause severe withdrawal in dependent drinkers, but gives no weekly number. 35 a week is 5 a day, about 9 UK units. UK guidance describes moderate dependence at about 15 to 30 units a day, so the warning starts earlier |
| Category High | Easy exercise only | This project's choice, to be careful |

No clinician has checked these limits or the warning texts.

**Guided tour:** `TourProvider` in `tour.jsx` stands above the pages and knows who may see the tour (`general_user` with `privacy_accepted`) and which button started it. `DashboardPage` shows `components/GuidedTour.jsx` when it is open. Another page, another account or signing out closes it. Pages with input that would be lost mark it with `data-unsaved`, and `Layout` asks before it leaves them. Nothing is written to the browser or the database.

**One plan per result:** `GET /action-plan` returns the plan of the latest result only. After a new assessment the old plan stays in `health_plans` and becomes read-only.

**Plan History:** `GET /action-plan/{id}` returns the plan of one result of the signed-in person, with the assessment it was made from. A result of another person gives the same 404 as a missing one. Only the translation can be saved for an older plan, beside the original text. Generating a plan or a next week always uses the latest result. In the website, `/plan/history` lists all plans and `/plan/{id}` shows one. The latest plan opens on `/plan` instead. My History and an older Assessment Result link to the plan too. The page adds the same fixed warnings as the active plan.

**Ticks** stay in `localStorage` of the browser. A plan generated in this browser starts with a saved empty list, so 0 ticks is a known fact. No saved list means "Not available": the page then shows tasks without boxes and never a zero. If a person makes a new plan for the same result, it replaces the old plan for good.

 `planStatus` in `PlanCalendar.jsx` works out the state from the dates and ticks: active, waiting (next week not generated), upcoming, ended or text (an old plan without days). The dashboard, the plan page and the warning on New Assessment all use it.

**Care Navigator:** the conversation is not saved by CardioXplain.

### 4.8 Administration

- Model Performance shows the saved test metrics, usage numbers and the activity log. It shows no health answers.
- User Management can create users, change roles, activate or deactivate accounts and set a temporary password.
- An administrator cannot deactivate themselves. The last active administrator cannot be deactivated or demoted. With another active administrator, they can give up their own role.

## 5. API endpoints

All addresses start with `/api`. "Consent" means that the Privacy Notice must be accepted and the AI limit applies.

| Method | Address | Who | Consent |
|---|---|---|---|
| POST | /auth/register | Everyone | Given in the form |
| POST | /auth/login | Everyone | |
| POST | /auth/logout | Signed in | |
| GET | /auth/me | Signed in | |
| POST | /auth/privacy-consent | Signed in | |
| POST | /predict | General user | Yes. With `?check=1` it only checks the form: nothing is saved and no AI is used |
| GET | /simulation | General user | |
| POST | /simulation | General user | Yes |
| GET | /history | General user | |
| GET | /history/{id} | General user | |
| POST | /history/{id}/translate | General user | Yes |
| POST | /navigator | General user | Yes |
| GET | /action-plan | General user | |
| GET | /action-plan/{id} | General user, own result | |
| POST | /action-plan/{id}/translate | General user, own result | Yes |
| POST | /action-plan | General user | Yes |
| POST | /action-plan/next-week | General user | Yes |
| POST | /action-plan/translate | General user | Yes |
| GET | /admin/metrics | Administrator | |
| GET | /admin/stats | Administrator | |
| GET | /admin/logs | Administrator | |
| GET, POST | /admin/users | Administrator | |
| GET, PATCH | /admin/users/{id} | Administrator | |
