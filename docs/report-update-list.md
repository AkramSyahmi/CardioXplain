# Report update list

Date: 2026-12-25, updated 2026-12-26 after Phase 20. This compares the EV1 report (`CB23065_PSM 2_EV1.pdf`, 199 PDF pages) with the system as it is now. Page numbers are the printed ones. The report itself was not changed.

Use with [technical reference](technical-reference.md), [requirements](requirements.md) and [evaluation summary](evaluation-summary.md). The new images are in the project's `RUBRIC` folder, outside the repository.

**Priority:** A = wrong or missing, fix first. B = outdated. C = wording and layout.

## 1. Diagrams

| Figure | Page | Problem | Action | Priority |
|---|---|---|---|---|
| ERD (captioned "Table 3.22") | 144 | Misses 2 tables, `texts` and `translations`. `plan_text` has the wrong type | Replace with `diagrams/figure-3.22-erd-v2.png`. Caption it as a Figure and renumber | A |
| 3.2 Technical pipeline | 73 | Shows feature selection, Random Forest and clinician pages, which do not exist. No smoking adjustment | Replace with `diagrams/figure-3.2-technical-pipeline-v2.png` | A |
| 3.21 Activity diagram | 141-142 | No consent step, attempt limit, smoking adjustment or text check | Replace with `diagrams/figure-3.21-activity-diagram-v2.png` | A |
| 3.9 Context diagram | 107 | No consent, notice or language choice | Replace with `diagrams/figure-3.9-context-diagram-v2.png`. The text must say **nine** inputs and **eight** outputs for the General User | B |
| 3.10 to 3.20 Use case diagrams | 109-137 | The ten use cases still match the system. Consent and sign-out belong to UC-100 | Keep. Decide with the supervisor about the earlier comment on the Administrator actor | - |
| 3.22 to 3.24 Folder structure | 168-170 | New files are missing: `security.py`, `ai_safety.py`, `demo.py`, `locales/`, `i18n.jsx` and more | Take new pictures in VS Code. Hide `uc.png`, `uc-crop.png` and cache folders | B |

## 2. Screenshots

All of Figures 3.25 to 3.35 show the first prototype, not the current system. New pictures are in `RUBRIC/screenshots/2026-12-25/`. They use the real system with invented people. The developer-only quick login box is hidden, because the real build does not have it. The dashboard, New Assessment, result, simulator and plan pictures must be taken again after Phase 20 (files 03 to 08, 10 and 12). **Figure 3.29** must show the main factors and the explanation in three steps. **Figure 3.30** must show both estimates with one decimal and the difference. The full dashboard needs a person with three or more results.

| Figure | Page | New file |
|---|---|---|
| 3.25 Login | 171 | `01-login.png` |
| 3.26 Registration | 171 | `02-register.png` |
| New: Privacy Notice | | `03-privacy-notice.png` |
| New: consent before use | | `04-consent-before-use.png` |
| 3.27 User dashboard | 172 | `05-dashboard.png` |
| 3.28 Risk assessment | 172 | `06-new-assessment.png` |
| 3.29 Results | 173 | `07-result.png` |
| 3.30 What-If simulator | 173 | `08-what-if-simulator.png` |
| 3.32 Prediction history | 174 | `09-history.png`. Take the newer one: `RUBRIC\phase-20-8\english-07-my-history.png` |
| 3.31 Health Action Plan | 174 | `10-health-action-plan.png`. Take the newer one: `RUBRIC\phase-20-8\english-11-active-plan.png`. Optional new figures: `english-12-plan-history-current.png` and `english-03-previous-plan.png` |
| 3.33 Care Navigator | 175 | `11-care-navigator.png` |
| New: Bahasa Melayu | | `12-dashboard-malay.png` |
| New: Quick Tour | | Not taken yet |
| 3.34 Admin dashboard (now "Model Performance") | 175 | `13-admin-performance.png` |
| 3.35 User management | 176 | `14-user-management.png` |

The metrics in the old Figure 3.34 (72.3%, 74.1%, 70.8%, 72.4%, 0.801) are prototype numbers. Do not use them. The older pictures in `RUBRIC/screenshots/` (15 November) are also outdated.

Credit the 3D heart on the login page as written in the README credits.

## 3. Chapters 1 and 2

| Place | Now | Change to | Priority |
|---|---|---|---|
| Abstract, 1.4.2 and 3.2.8 | No mention of consent, language or AI checks | Add one sentence for each where the features are listed | B |
| 1.4.2 Risk prediction (p. 28) | "estimate the probability that cardiovascular disease and labels it" | "estimate the probability that cardiovascular disease is present and label it" | C |
| 1.4.2 Admin monitoring (p. 28) | "anonymous system usage statistics" | The statistics are totals, but the activity log shows account numbers. Say "usage totals and an activity log with account numbers" | A |
| 1.4.4 System boundary (p. 30) | "does not use real patient data" | Keep, and add that health answers from users are stored, and partly sent to DeepSeek with their agreement | A |
| 1.4.6 Limitations (p. 31) | General list | Add: disease present now, not 10-year risk. Data not Malaysian. Ages outside 30 to 65 less reliable. Public use blocked by the items in the evaluation summary | A |
| Thesis organization (p. 32) | "three main chapters" | Match the final number of chapters | A |
| Chapter 2 comparison | Framingham, QRISK3 and PREVENT predict future risk | Add that CardioXplain estimates disease present now, so the percentages cannot be compared directly | A |

## 4. Chapter 3, method

| Place | Now | Change to | Priority |
|---|---|---|---|
| Table 3.2, 3.2.4, 3.2.5 | Feature selection by correlation and importance | All 12 features are used. BMI is calculated. 70,000 rows become 68,597 | A |
| 3.2.6.2 step 4 (p. 79) | Validation set and early stopping | Not used. The number of trees (351) was chosen by cross-validation | A |
| 3.2.6.2 step 6 (p. 79) | "joblib or the native XGBoost save_model" | The native `save_model` in JSON format was used | B |
| 3.2.6.3 (p. 81) | "Grid search or randomised search" | Randomized search was used: 40 combinations, 5 folds, best AUC 0.7978. Add the final settings to the table | A |
| 3.2.6, new part | Missing | Monotonic constraints, with the comparison in the evaluation summary | A |
| 3.2.6, new part | Missing | Framingham smoking adjustment: reason, numbers, limits. | A |
| 3.2.7.1 (p. 82) | Baseline is the average over the whole training dataset | The baseline (46.8%) is the average over 100 background rows from the training data. Probability mode. The smoking row includes the adjustment | A |
| 3.2.7.2 (p. 83) | "top 3 to 5 features", "general users and clinicians" | The page shows all 12, and the top 3 go to the AI. The readers are the public, not clinicians | A |
| 3.2.8.1, 3.2.8.2 | Prompt and simple call | Add the text checks, fallback, fixed warnings, Malay, time limits and what is sent (reference, 4.7) | A |
| 3.2.8.3 Example (p. 86) | An example of 0.78 with an invented text | Use a real one, for example the result in `07-result.png` | B |
| 3.2.9.3 | "scaler or encoder" | None is used | A |
| Table 3.4 (p. 80) | Only explains the metrics | Give the results in Chapter 4 | B |

## 5. Chapter 3, requirements and use cases

| Place | Page | Change | Priority |
|---|---|---|---|
| Table 3.13 | 100-102 | Use the updated FR01 to FR11 and add FR12 to FR15 | A |
| Table 3.14 | 103-104 | Use the updated criteria | A |
| Table 3.15 | 105 | CL02 must change. Add CL06 | A |
| Table 3.17, UC-100 | 113 | The brief description says that administrators register themselves, but they cannot. Add the privacy box, consent for older accounts, the attempt limit and sign-out | A |
| Table 3.18, UC-200 | 116 | Precondition: notice accepted. Give the ranges (age 18 to 100, height 120 to 250 cm). A1: the ready-made text is also used when the numbers or category in the AI text are wrong. Before the form, the page warns when a new result would make an unfinished plan read-only, and a dialog ("Start a new assessment?") asks again before the result is made. *Keep Current Plan* keeps the form | A |
| Table 3.19, UC-300 | 119 | When SHAP fails, the score is still shown. The page shows the main factors first, and the full chart opens on request | B |
| Table 3.20, UC-400 E1 | 122 | A ready-made text is shown, not "currently unavailable" | A |
| Table 3.21, UC-500 | 125 | Both estimates use the current model and show one decimal. Nothing is saved. The values are not used for a health plan. Shown numbers are rounded down, and the difference is shown minus shown, at most 0.09 points from the exact one | B |
| Table 3.22, UC-600 | 128 | An old explanation can be translated and is then saved | B |
| Table 3.23, UC-700 | 130 | Add emergency and crisis answers and the blocked reply | A |
| Table 3.24, UC-800 | 132 | The actions are now in a row menu. An administrator cannot deactivate their own account. The last active administrator cannot be deactivated or demoted | B |
| Table 3.25, UC-900 | 135 | "Anonymous" fits the totals but not the activity log, which shows account numbers | A |
| Table 3.26, UC-1000 | 137 | Each task has a category, a short title, steps under "How to do it" and, when needed, a warning that is always in view. One plan per result, and a new assessment starts without a plan. A1 must change: the plan uses the saved assessment only. The simulator may suggest a focus that the user can tick, never its values. After the last day, the page suggests a new assessment. Older plans stay readable in Plan History (from My History, Assessment Result and the plan page), but cannot be changed. Add this as an alternative flow. Progress is shown only in the browser where the tasks were ticked | A |

## 6. Chapter 3, data design

| Place | Page | Change | Priority |
|---|---|---|---|
| Table 3.27 ERD explanation | 145 | Add `privacy_consents`, and explain why `security_events` is not linked. The `health_plans` text says "exactly one", but the relationship is zero or one | A |
| Tables 3.28 to 3.34 | 148-161 | Use the data dictionary in the reference. Keys are signed, but Tables 3.30 to 3.33 say "Unsigned". `role` and `status` have no default in the database, the program sets it | A |
| Table 3.32 llm_narratives | 158 | Add `texts` | A |
| Table 3.33 system_logs | 159 | Use the current list of actions | B |
| Table 3.34 health_plans | 161 | `plan_text` is MEDIUMTEXT with JSON. Add `translations` | A |
| Two new tables | | `security_events` and `privacy_consents` | A |
| Tables 3.35 and 3.36 | 162-165 | The text calls them "Table 3.22" and "Table 3.23". Add the three amounts and the ranges of the form | A |

## 7. Testing plan and Chapter 4

UAT cases to add to Table 3.37 (p. 180). The outcome stays empty until real testers do them.

| New case | Expected result |
|---|---|
| Create an account without the privacy box | The account is not created and a message is shown |
| Sign in with an account made by an administrator | The Privacy Notice comes before the user pages |
| Use "I don't know" for blood pressure | The result is marked as estimated |
| Change the language to Bahasa Melayu | Pages and explanation change |
| Sign out and press Back | No personal page is shown |
| Create a user and reset a password (administrator) | The person can sign in with the temporary password |

Chapter 4 can use the evaluation summary for the model, tests, performance, audits and limitations. The figures in `backend/ml/output/figures/` (confusion matrix, ROC curve, two SHAP charts) match the final model. Results of UAT and the questionnaire do not exist yet.

Report the weak numbers too: recall 67.6%, the safety filter figures, and everything that was not tested.

## 8. Numbering and spelling

- Two figures have the number 3.2 (p. 73 and p. 90), and two have 3.35 (p. 176 and p. 188).
- "Table 3.22" is used for the ERD and for UC-600.
- Section 3.8.3 appears twice (p. 170 and p. 171).
- Spelling: Registeration, Registerteration, Interfsce, Entitiy Rellationship, helath, ttols, "andand".
- Update the lists of figures and tables after all changes.
