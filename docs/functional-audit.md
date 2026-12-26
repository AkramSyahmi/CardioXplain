# Functional audit

Date: 2026-12-25. Workflows were run with made-up people on a separate temporary database. The real database was only read, except for one column that was made larger (bug 1).

## Bugs found and fixed

| # | Problem | Root cause | Fix |
|---|---|---|---|
| 1 | A 30-day Health Action Plan could not be finished: Week 4 failed with a server error. | One week is 14 to 20 KB. `health_plans.plan_text` was a `TEXT` column, which stops at 65,535 bytes. A real plan reached 67,986 bytes at Week 4. | The column is now `MEDIUMTEXT` (`models.py`, README upgrade line). |
| 2 | After signing out and signing in as another person, the browser's Back button showed the first person's result. Their What-If values could also be used for the other person's plan. | The browser keeps page data for the Back button, and the pages did not check who it belonged to. | The page data now carries the account number, and other accounts' data is ignored. |
| 3 | With two tabs open, one tab could show Ali while a new assessment was saved to Siti's account. Signing out in one tab left the other open. | All tabs share one saved login, but a tab only read it when it was opened. | Each tab follows the shared login. A different account starts with empty pages. |
| 4 | A user whose role was changed stayed on pages that only gave errors. | The website kept the old role until the page was reloaded. | A "no permission" answer makes the website check the account again and open the right home page. |
| 5 | The AI was told that the model uses only Yes/No for smoking, and it got codes such as "cholesterol 3". One saved explanation repeats "a cholesterol level of 3". | The prompt was not updated when cigarettes per day were added (CHANGES #29), and it did not use the words the other prompts use. | The prompt states the right rule and uses words. |
| 6 | Two administrators who deactivated each other at the same moment caused a database deadlock and a server error. With other timing, no active administrator could be left. | The check and the change were not protected together. | The administrator rows are locked during the check, so the second request is refused with the normal message. |
| 7 | The safety filter could miss a medicine dose in a health plan when the AI used a special space ("50 mg"). | The filter checked an escaped copy of the text. | It checks the text as written. |
| 8 | A script error in User Management when scrolling after a role change. | The menu still listened for scrolling after its row had moved to the other group. | The menu checks that it still exists. |
| 9 | A late answer to an old login could sign out a new login. | Every 401 removed the saved login. | Only a 401 for the current login does. |
| 10 | Phones said "stays the same" when the What-If estimate changed by less than 0.1 points. | The phone text did not get the exact scores. | It uses the same rule as the desktop. |
| 11 | "Diastolic cannot be higher than systolic" stayed after the systolic number was corrected. | Only the edited field's own message was removed. | Editing the systolic number also removes it. |
| 12 | In development, changing the language in the simulator sent the same request twice. | React runs effects twice in development. | Both share one request. |

## Duplicate sign-in rows

This is not a bug in the login code. One sign-in, a double click and the Enter key each write one row, and reloading the page writes none. All 239 repeats within 10 seconds belong to the two test accounts, on 14 November (1), 23 December and 24 December. The December ones match the automated browser checks, which signed in several times at once. No other account has a repeat. The old rows were not deleted.

## Test results

| Check | Result |
|---|---|
| Backend tests | 221 passed (6 new) |
| Frontend tests | 192 passed (8 new) |
| Production build | Works, and does not contain the quick login |
| Live API checks: every address with no login, a wrong login, a user and an administrator; all input limits; saving; admin rules | 248 of 248 passed |
| Prediction, saved history and What-If with the same values | Same score and same SHAP values |
| SHAP total against the score, 400 random people | Largest gap 0.04 percentage points (rounding) |
| Model results worked out again from the test set | Same as `metrics.json`: accuracy 73.4%, AUC 0.8015 |
| 28 saved results worked out again | 17 the same. The other 11 are from before or around the smoking change (CHANGES #29) and keep their old score. |
| Real AI: explanations, What-If, Care Navigator, translation, in English and Malay | Passed on made-up data |
| Real AI: a full 30-day plan | 30 days, 5 weeks, 7 to 17 seconds a week |
| Ticks on the plan and the dashboard, after a reload | Match |
| Server off, server error, slow answer, ended session, on the main pages | Clear message, nothing typed is lost |
| Malay on every page, including form errors | No English left except the tagline. A plan written in English is shown in English with a "translating" note until the AI has translated it (8.7 seconds in one test). |

## Known limits, not changed

> Later on 2026-12-25 the first three were fixed (CHANGES #105), and a blocked answer now has its own message (#103).

- `run.py` has debug mode on. Turn it off before anyone else can reach the computer.
- There is no limit on wrong passwords, and no privacy page saying that health inputs go to DeepSeek.
- Signing out forgets the login in the browser. The server would still accept a copied login for up to 8 hours.
- Ticks are saved in one browser only.
- Results saved before CHANGES #29 keep their old score, so the simulator can show a different "Your assessment" for them.
- An answer stopped by the safety filter shows "currently unavailable".

## Not tested

Firefox and Safari, a real phone, a screen reader, many users at once, a published website, and whether the Malay sounds natural to a fluent speaker. AI answers differ each time, so the AI checks are samples.

> Repeated on 2026-12-26 after Phase 20: `phase-20-7-release-readiness.md`. The results above stay as they were measured on 2026-12-25.
