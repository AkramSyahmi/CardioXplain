# Final desktop QA (Phase 11)

Date: 2026-12-23. Desktop only. Workflows were run with made-up data on a separate temporary database, so no saved user data changed.

**Status: ready for academic demonstration with documented limitations. Not ready for real healthcare use.**

## What was tested

| Check | Result |
|---|---|
| 9 signed-in pages at 1280x720, 1366x768, 1440x900, 1536x864, 1920x1080 and 2560x1440, sidebar open and narrow (108 checks) | No sideways page scroll, cut text or hidden Sign Out |
| Pages that need login | All 8 tested addresses go to the login page |
| Sign in, wrong password, register, weak password, quick login, sign out | Passed |
| First assessment, empty form, double click on Predict Risk | Passed, only one result saved |
| Assessment with unknown blood pressure, cholesterol and glucose | Uses 120/80, Normal and Normal, marked as estimated |
| History, opening an old result, another user's result | Passed, another user's result gives "not found" |
| What-If Simulator | Same values give the same result; nothing is saved to history |
| Health Action Plan with the real AI | Created in 34 seconds; ticks stay after a reload and match the Dashboard |
| Care Navigator with the real AI | Answers, but see the limits below |
| Admin: pages, create user, deactivate, blocked login, normal user blocked | Passed |
| 8 random assessments | Score = baseline + SHAP effects (baseline 0.4677 to 0.4680). Saved values, whole percent and category all match |
| Text contrast on plain backgrounds, control names, headings, first 12 Tab stops | No problem found on login or the 7 user pages |

The backend code has not changed since before Phase 01, so predictions, thresholds and SHAP values are the same as before the UI work.

Not tested: a real screen reader, other browsers, a published website, many users at once.

## What the numbers mean

- The model estimates how likely the `cardio` label is (cardiovascular disease present now). It has no time period, such as 10 years.
- Calibration was not measured. The 40 and 70 limits come from report Table 3.36, not from a clinical source.
- SHAP effects are percentage points of the estimate. They show what the model used, not a medical cause.
- More detail: "Clinical wording" in design-system.md.

## Known limits

| Level | Problem | Demo | Real use |
|---|---|---|---|
| High | Care Navigator often says the result is a "10 year" risk | Avoid asking what the result means | Must fix |
| High | AI text can treat a typical value as a real healthy reading | Use real numbers in the demo | Must fix |
| High | The AI instructions say lifestyle is only Yes/No, but cigarettes per day change the score | Small | Must fix |
| High | Debug mode is on and failed logins are not limited | None | Must fix |
| Medium | No privacy page, although health inputs go to DeepSeek | Be ready to explain | Must fix |
| Medium | History does not mark estimated results, and older smoker results use an older calculation | Small | Fix |
| Medium | Plan ticks are saved only in one browser | Use one browser | Fix |

All other open items are under "Deferred work" in design-system.md.

## Demonstration checklist

1. Start MySQL, then `python run.py` in `backend` and `npm run dev` in `frontend`.
2. Check the internet connection. The written explanation, plan and Care Navigator need the DeepSeek API.
3. Open http://localhost:5173 at 1366x768 or larger and sign in with a test account.
4. Dashboard: latest score, trend, biggest pushes.
5. New Assessment: use made-up numbers and real-looking blood pressure, not "I don't know".
6. Result: gauge, then the SHAP chart from the 47% baseline to the score.
7. My History: open an older result.
8. What-If Simulator: change cigarettes to 0 and exercise to 150.
9. Health Action Plan: make it before the demo, because it can take up to 45 seconds. Tick one task and show the Dashboard.
10. Care Navigator: use "Which factors affected my result?".
11. If the AI is down, the score and SHAP chart still work and a ready-made explanation is shown.
