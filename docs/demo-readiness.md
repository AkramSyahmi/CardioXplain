# Demonstration readiness

Date: 2026-12-25. Tested on this laptop in one Chromium browser, with invented people in a separate database and the real DeepSeek AI. How to run the demonstration: `demo-guide.md`.

> Rehearsed again on 2026-12-26 from a clean copy: all 10 steps gave the expected results (`phase-20-7-release-readiness.md`, part 11).

**Result: ready for a supervised demonstration on this laptop. Not ready for the public** (see `security-audit.md`).

## Problems found and fixed

| Severity | Problem | Fix |
|---|---|---|
| High for a demo | A plan sometimes failed with "currently unavailable" although the AI had answered: 2 of 18 real plans for the low-risk person, and 1 of 3 when the demo accounts were first made. The AI joined all days into one, or stopped after one day. | Joined days are read correctly. An incomplete week is asked for once more when at least 20 of the 45 seconds are left. Afterwards 24 of 24 real plans worked. This lowers the chance of a failure; it cannot remove it. |
| Low | The browser tab of the desktop Care Navigator had no page name. | Added, with a test. |
| Low | The keyboard ring around the 3D heart was black on a black background. | Now light. |
| Low | The README did not say how to create the database or the first administrator. | Added, and tested from a clean copy of the project. |

## Workflows checked in the browser

| Part | Result |
|---|---|
| Register, privacy box, sign in, quick login | Works. Registration without the box is refused |
| Assessment, result, SHAP, explanation | Works. Result in 1.3 to 1.6 seconds with the AI text |
| History | Works, newest first |
| What-If | Works in under 1 second, nothing is saved |
| Health Action Plan | New plan in 16 seconds. A tick is still there after a reload |
| Care Navigator | Answered in 1.3 seconds, with the same numbers as the result page |
| Model Performance | Same numbers as `ml/output/metrics.json` |
| User Management | Role change, weak password refused, deactivate, blocked login, reactivate. A role change also reaches a signed-in user |
| Two tabs, Back button | Sign-out and a new sign-in reach the other tab. Back does not show another account's result |
| Bahasa Melayu | No English sentence found on the pages checked after the AI translation had finished. A fluent speaker has not reviewed it |
| Server unreachable, server error, slow reply | Clear message on five pages, no endless loading. The assessment form keeps its answers |
| Plan or chat failure | Message and Try Again. The old plan and the question stay |
| Session ends | Back to the login page with a reason |
| Layout | 8 user pages in Malay at 1280, 1440 and 1920 pixels: no sideways scroll |
| Keyboard and names | First 14 Tab stops on 7 pages show a focus ring. One main heading per page. No missing image text |
| Reduced motion | No running animation on the Dashboard |
| Quick login | In `npm run dev` only. Not in the production build |

Not tested: a screen reader, other browsers, a projector, another computer.

## Model evidence

`venv\Scripts\python ml\check_model.py` loads the saved model and repeats the evaluation without training. The result was identical to the saved file.

| Accuracy | Precision | Recall | F1 | AUC | Unseen people |
|---|---|---|---|---|---|
| 73.4% | 75.9% | 67.6% | 71.5% | 0.8015 | 13,720 |

Method: Kaggle cardiovascular dataset, cleaned, 80:20 stratified split. 40 settings were compared with 5-fold cross-validation on the training part only (AUC 0.798, standard deviation 0.002). The test part was used only for the final evaluation.

Calibration, measured now for the first time (Brier score 0.181; 0.25 is a coin flip):

| Estimate | People | Average estimate | Really had the disease |
|---|---|---|---|
| 0 to 9% | 404 | 7.1% | 5.2% |
| 10 to 19% | 1,364 | 15.2% | 13.0% |
| 20 to 29% | 2,262 | 25.2% | 24.6% |
| 30 to 39% | 2,113 | 34.7% | 35.6% |
| 40 to 49% | 1,527 | 44.8% | 45.1% |
| 50 to 59% | 1,220 | 54.8% | 56.2% |
| 60 to 69% | 754 | 64.2% | 68.4% |
| 70 to 79% | 938 | 75.8% | 77.0% |
| 80 to 89% | 2,891 | 84.8% | 84.9% |
| 90 to 100% | 247 | 91.4% | 86.6% |

This is for the XGBoost score. The smoking adjustment, which changes a smoker's score by cigarettes per day, comes from another study and could not be checked this way.

## Known limitations

- The estimate is about disease being present now, not about the future.
- The data is not Malaysian. The model learned from people of about 30 to 65 years.
- The 40% and 70% limits are this project's choice, not clinical ones.
- Alcohol and exercise are Yes or No for the model.
- The explanation, plan, chat and translations need the internet and DeepSeek. The score and SHAP do not. AI texts pass automatic checks, but mistakes can remain.
- A new assessment starts without a plan. The old plan becomes read-only and can be opened in Plan History (since Phase 20.8).
- Plan ticks are saved only in one browser.

## Still to do for EV2

1. Formal UAT with real testers. No formal UAT result exists yet, and none was made up.
2. Malay review by a fluent speaker.
3. One practice on the real projector and network.
4. New screenshots in the report, and the poster.
