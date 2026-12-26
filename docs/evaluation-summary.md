# Evaluation summary

Date: 2026-12-25. One place for the final test, model and audit results. The details stay in the report of each phase. All checks were made by the project itself on one laptop, not by an independent tester.

## 1. Automated tests

Run again on 2026-12-26 after Phase 20.8 (Plan History). Phase 20.7 had 514 backend and 259 frontend tests, and its figures are in `phase-20-7-release-readiness.md`. On 2026-12-25 the numbers were 401 backend tests, and 486 before the fixes of Phase 20.7:

| Suite | Result | Evidence |
|---|---|---|
| Backend (pytest) | **519 passed, 0 failed, 0 skipped** | `backend/tests/results.txt` |
| Frontend (Vitest) | **273 passed, 0 failed**, 27 files | `npm test` |
| Production build | Works, 626 KB of JavaScript (191 KB compressed) | `npm run build` |
| Lint | No errors, some warnings about live reload | `npm run lint` |
| npm audit | 0 known vulnerabilities | `npm audit` |

| Backend test area | Tests |
|---|---|
| Sign-in, security, consent (`test_auth`, `test_auth_helpers`, `test_security`, `test_hardening`, `test_privacy_consent`) | 83 |
| Prediction, unknown values, amounts, smoking, percentage (`test_predict`, `test_unknown_values`, `test_lifestyle_amounts`, `test_smoking_adjustment`, `test_risk_percent`) | 36 |
| Services and AI safety (`test_services`, `test_ai_audit`, `test_risk_meaning`) | 147 |
| What-If (`test_simulation`) | 40 |
| History and language (`test_history`, `test_language`) | 28 |
| Care Navigator (`test_navigator`) | 13 |
| Health plan (`test_action_plan`, `test_plan_reliability`, `test_plan_safety`) | 116 |
| Administration (`test_admin_users`, `test_admin_monitor`) | 20 |
| Audits and performance (`test_audit`, `test_performance`, `test_review_phase5`) | 25 |
| Online UAT server and daily AI limit (`test_uat`) | 11 |
| **Total** | **519** |

248 of 248 API checks also passed on a running server. That run was before the consent change (#109) and was not repeated. The consent change has its own 14 backend tests.

**Browsers.** On 2026-12-25 the same 16 steps passed in Chrome 159, Edge 159 and Firefox 159 (Playwright's test build, not the normal download) at 1440 x 900: login page with the 3D heart, wrong password, registration, sign-in, form errors, assessment and result, What-If, Care Navigator and its pop-up, history, Malay, sign-out and Back, dashboard, a plan tick kept after reload, administrator pages, and the consent screen with decline. The score was 75% in all three. No page error, sideways scrolling or cut-off button was found. It ran with invented people in the demo database.

On 2026-12-26 a longer journey (21 steps, from registration to sign-out, with a reassessment) passed in Chrome and Firefox in English and in Edge in Malay.

## 2. Model

The model file has not changed since the training on 2026-11-11. `python ml\check_model.py` was run again today and gave the same numbers.

| Data | People |
|---|---|
| Kaggle dataset | 70,000 |
| Removed (duplicates and impossible values) | 1,403 (2.0%) |
| After cleaning | 68,597 |
| Training (80%) | 54,877 |
| Test (20%), never used in training | 13,720 |

| Metric on the test set | Final model | Without monotonic constraints |
|---|---|---|
| Accuracy | **0.7336** | 0.7339 |
| Precision | **0.7590** | 0.7582 |
| Recall | **0.6764** | 0.6786 |
| F1-score | **0.7153** | 0.7162 |
| AUC | **0.8015** | 0.8048 |

The constraints cost very little accuracy. They stop results that make no sense, such as a higher blood pressure giving a lower risk.

| | Predicted no CVD | Predicted CVD |
|---|---|---|
| Actual no CVD | 5,473 | 1,458 |
| Actual CVD | 2,197 | 4,592 |

| Category | People | Actually have CVD |
|---|---|---|
| Low | 6,143 | 24.5% |
| Moderate | 3,501 | 54.0% |
| High | 4,076 | 83.2% |

- Cross-validation AUC: 0.7978 ± 0.0018 (40 combinations, 5 folds).
- Settings: 351 trees, depth 6, learning rate 0.0218, subsample 0.871, column sample 0.6746.
- Brier score: 0.1808. The table of estimated and real shares is in `demo-readiness.md`.
- SHAP: baseline plus effects equals the model's probability, with a largest difference under 0.000001.
- Largest average effects: systolic pressure 15.2 points, age 6.1, cholesterol 3.8, diastolic pressure 3.4, BMI 2.3, exercise 1.7.

**These numbers are for the XGBoost score only.** The effect of the Framingham smoking adjustment on accuracy was not measured. The adjustment comes from 3,803 people: odds ratio 1.0205 per cigarette (95% interval 1.0124 to 1.0287), and 1.4935 for smokers (1.2209 to 1.827).

## 3. Audits

| Audit | Result | Report |
|---|---|---|
| Functional | 12 bugs found and fixed. 248 of 248 API checks passed. SHAP matched the score for 400 random people within 0.04 percentage points. Repeated on 2026-12-26 with 600 invented profiles: at most 0.0314 points | `functional-audit.md`, `phase-20-7-release-readiness.md` |
| AI | 13 problems found and fixed. 158 real replies, none blocked by mistake or missing. 14 of 14 prompt injections refused. 24 of 24 new plans worked after the last fix | `ai-audit.md`, `release-readiness.md` |
| Performance | 9 bottlenecks fixed. See the table below | `performance-audit.md`, `release-readiness.md` |
| Security | 11 findings fixed, then recorded consent added. 20 wrong passwords at once: 5 normal refusals, 15 blocked | `security-audit.md` |
| Demonstration | The full script was run and gave the expected results | `demo-readiness.md`, `demo-guide.md` |

**Safety filter on new sentences.** In the first set it missed 13 of 22 unsafe sentences. After it was widened, a second set gave 7 missed of 20 unsafe, and 1 wrongly blocked of 20 safe. Those were fixed too, but there is no newer independent figure. Report these numbers together with the good ones.

| Measurement | Before | After |
|---|---|---|
| History with 200 results | 118.7 ms, 202 queries | 13.2 ms, 2 queries |
| 20 people asking the AI at once (pretend AI) | 14 answered | 20 answered, slowest 6.1 s |
| Loading a health plan | 90.8 KB | 42.1 KB |
| Translating a plan week (real AI) | 13.0 s | 8.0 s |
| Prediction with SHAP | 33.3 ms | 37.8 ms (security checks added) |

## 4. Known limitations

**Model**

- It estimates disease present now, not a future risk.
- Recall is 67.6%, so it misses about 1 in 3 people with the disease.
- The data is not Malaysian. Ages outside 30 to 65 are less reliable, and people over 65 may be underestimated.
- The 40% and 70% limits are this project's choice, not clinical ones.
- Alcohol and exercise are only Yes or No for the model.
- The smoking adjustment comes from another study with another outcome (heart disease within 10 years).
- The licence of the Framingham copy on Kaggle is unknown. The file is not shared.

**AI**

- The filter looks for known wording, so an unsafe sentence can still pass.
- The number check does not cover Navigator replies.
- AI answers change each time, so the results are samples.
- No clinician and no fluent Malay speaker has checked the texts.

**System**

- Plan ticks are kept in one browser only.
- A new assessment starts without a plan.
- No email check, no "forgot password", no two-step login.
- No button to withdraw consent, or to download or delete your own data.
- Eleven older results keep a score from before the smoking adjustment. The page says so.

**Not tested:** real users (UAT), Safari, a real phone, a screen reader, many real users, a public server.

## 5. Deployment blockers

The system is ready for a demonstration and for UAT on this laptop. Invited testers can also use a temporary address (`uat-online.md`). It is **not ready for the public**:

1. No HTTPS and no production server.
2. The database is used as `root`.
3. No contact address in the Privacy Notice, and no way to delete or download your own data.
4. No backup, and no rule for how long data is kept.
5. No Content-Security-Policy on the web server that will host the pages.
6. No legal or ethics check of the notice and of sending health data to DeepSeek in China.
7. `pillow 13.0.0` has a known vulnerability (CVE-2026-137940). CardioXplain does not use the affected part. Check for a fixed version first.

## 6. Development history

204 commits from 2026-11-11 to 2026-12-25 before this document. Each change from the proposal has a numbered row in `CHANGES.md` (109 rows before this document).
