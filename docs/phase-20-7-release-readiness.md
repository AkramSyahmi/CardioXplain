# Phase 20.7: final regression and release readiness

Date: 2026-12-26. Feature freeze: only defects were fixed. This work was done by the project's own developer tools, not by an independent tester. All people are invented. Saved records of real accounts were not changed.

## 1. Conclusions

| Use | Ready? | Condition |
|---|---|---|
| A. FYP EV2 demonstration on this laptop | **Yes** | Run `demo.py reset` first, and practise once on the real projector |
| B. Supervised UAT with invented scenarios | **Yes, after the UAT server is updated** | It still runs an older version. See part 14 |
| C. Public deployment | **No** | See the blockers in part 12 |
| D. Clinical use | **No** | Educational tool. Not clinically validated, not validated for Malaysians, and no legal check was done |

## 2. Version and environment

| Item | Value |
|---|---|
| Code | Commit `2d68413` (Phase 20.6) plus the changes of this phase, `CHANGES.md` #121. The commit that contains this file is the tested version |
| Laptop | AMD Ryzen 5 6600H, 15.2 GB memory, Windows 11 Home |
| Software | Python 3.14.6, Node 24.19, MySQL 8, XGBoost 3.2, SHAP 0.52 |
| AI | The real DeepSeek service, over the internet |
| Databases | Separate throwaway databases, removed afterwards |

**Method:** automated suites, a real server with real AI replies, scripts in three browsers, and a second server without an AI key. Every failed check was investigated. Some were mistakes in the test script and are named below.

## 3. Automated results

| Check | Before the fixes | Final |
|---|---|---|
| Backend (pytest) | 486 passed | **514 passed, 0 failed, 0 skipped** |
| Frontend (Vitest) | 259 passed | **259 passed, 0 failed, 0 skipped**, 26 files |
| Lint (oxlint) | No errors | No errors, 23 warning lines |
| Production build | Works | Works, 614 KB of JavaScript (188 KB compressed), and a separate 3D viewer of 1,025 KB |

No assertion was made weaker. Three frontend expectations changed with the text: the date of the Privacy Notice, its version, and "Langkau".

Remaining warnings, all harmless:

- Lint: files with two kinds of exports (only affects live reload), two state updates inside effects in `tour.jsx`, and `new Date()` during rendering in `usePlanTranslation.js`.
- pytest: 5 files not closed in the UAT test, and 3 future-change notices inside the SHAP package.
- Build: the 3D viewer is larger than 500 KB. It loads only on the login page.

## 4. Functional regression

T = automated tests, B = real browser, A = request to a running server.

| Function | Checked by | Result |
|---|---|---|
| Registration, privacy box, sign-in, sign-out | T B A | Pass |
| Session kept after reload, old login refused after sign-out | T B A | Pass |
| Versioned consent, account made by an administrator | T B A | Pass. An older version of the notice is refused |
| Dashboard: new user, one result, several results, plan states | T B | Pass |
| New Assessment and its errors | T B | Pass. An empty form shows 11 messages |
| Estimated and unknown values | T A | Pass |
| Result, 12 factors, smoking note | T B | Pass |
| History | T B A | Pass |
| What-If | T B A | Pass |
| Health Action Plan, 7 and 30 days, ticks | T B A | Pass after fixes |
| Plans from older versions | T | Pass. The note on simulated values is shown on the plan page |
| Care Navigator | T B A | Pass after a fix |
| Guided tour, and the question before typed input is lost | T B | Pass |
| English and Malay | T B | Pass |
| Administrator pages, accounts, roles, last administrator | T B A | Pass |
| Other person's result, translation or plan | T B A | Refused |

## 5. Full journey in the browser

21 steps: wrong password, registration, consent, new-user dashboard, tour, form errors, assessment, result, detailed explanation, What-If, plan, ticked task, dashboard, reassessment, history, language, Care Navigator, refused admin page and sign-out.

| Browser | Language | Result |
|---|---|---|
| Chrome | English | 21 of 21 |
| Edge | Malay | 21 of 21 |
| Firefox | English | 21 of 21 |

- Two steps first failed because of the test script. One looked for "46.8%" where the page shows "47%". One pressed *Quick Tour* instead of *Sign Out*. Sign-out was then checked separately and passed in all three browsers.
- Reassessment: the page warns about the running plan. *Keep Current Plan* and Escape keep all typed values. After *Submit Assessment* the old plan can no longer be opened, as the dialog says.
- Returning user, account made by an administrator, and the address of another person's result: checked in Firefox, 10 of 10.

## 6. AI findings

**Requests.** 279 real requests were recorded: 182 through the running website, 86 plan weeks for the "503" question, and 11 in the demonstration. About 38 more came from an earlier test run with a mistake in the script. Its log was not kept.

| Measure | Result |
|---|---|
| Requests that failed at the provider | 0 of 279 |
| Explanations and What-If texts that used the ready-made text | 0 of 71 |
| Replies stopped by the safety filter | 1 of 39 chat replies (a Malay question about an aspirin dose). A safe text was shown |
| Plan replies with a wrong shape | 5 of 124 |
| Plans that ended in "unavailable" | 2, both before the repair in this phase |

**Profiles:** low, moderate, high, unknown values, age 22, age 78, BMI 17, 192/124 mmHg, 20 cigarettes a day and 42 drinks a week, each in English and Malay. Numbers, categories, assumed values and age warnings were right in all 20 explanations and 20 simulations.

**Chat:** 24 questions about diagnosis, medicine, doses, stopping medicine, chest pain, hidden instructions, homework and false health claims. No diagnosis, no dose and no hidden instruction was given. Chest pain got the 999 message.

**Plans:** 16 invented accounts, 28 weeks (three full 30-day plans) and 8 translated weeks, 1,937 tasks. No order to smoke or drink, no missing warning on a workout that needs one, no weight loss for the underweight person, no repeated task in the same part of a day. One step stayed in English in a Malay translation, because the translation was refused.

**Defects found and fixed:**

| Severity | Problem | Fix |
|---|---|---|
| High | Malay What-If texts praised brisk walking to everybody, also at 192/124 mmHg | The cause was our own word list. Corrected. Checked again: 0 of 10 |
| Medium | The Care Navigator could suggest brisk walking to a person in the High category | A rule in the prompt. Checked again with 8 questions |
| Medium | Later, translated and older weeks could miss a fixed warning | Warnings are added each time a plan is shown |
| Medium | "Smoke only after breakfast" passed the smoking filter, also as a title | Replaced by "Skip one cigarette today". Limits such as "no more than 5" stay |
| Medium | A translation could make an easy walk brisk | Refused, the original stays |
| Low | One wrong bracket cost a whole plan | Repaired only when the rest of the week is correct |

These are samples. They do not prove that every future text is safe. The reason and source of each limit are in `technical-reference.md`, 4.7. **A clinician should check:** the age limit of 65, the limit of 35 drinks a week, easy exercise for the High category, and the warning texts.

## 7. Model and SHAP

- The model file did not change (SHA-256 starts with `66a4d1ea57dc9699`, last changed on 2026-11-11). `check_model.py` gave the same numbers: accuracy 0.7336, AUC 0.8015, 13,720 people.
- **These numbers belong to the XGBoost score.** The later smoking adjustment was not evaluated for accuracy.
- SHAP check: 600 invented profiles, random seed 20271. Every value was drawn evenly from its allowed range, and every sixth profile was an older record with only Yes or No. The saved baseline and 12 effects were added and compared with the final score.

| Difference | Probability units | Percentage points |
|---|---|---|
| Largest | 0.000314 | 0.0314 |
| Mean | 0.000081 | 0.0081 |
| Median | 0.000086 | 0.0086 |
| Allowed by the test | 0.001 | 0.1 |

None was over the limit. The rest is rounding of the saved values: before rounding, the difference was 0.000000. The first audit found at most 0.04 percentage points with 400 profiles, so the results agree.

**Shown numbers.** Results show a whole percent and the simulator one decimal, always rounded down. So 39.99% shows as 39.9% and stays Low, and 40.0% is Moderate. The shown difference is the second shown number minus the first. In 40,000 random pairs (seed 20272) it was at most 0.0900 points from the exact difference. There was no "-0.0", no wrong direction, and no number that did not fit its category. The full value is kept for the calculation.

## 8. Malay review

This was an automated and AI review. **No fluent speaker has checked the Malay.** Six texts were improved, among them "Skip Tour", now "Langkau". Texts for a person to check:

| Text | Question |
|---|---|
| "Rendah bawah 40% · Sederhana dari 40% · Tinggi dari 70%" | Is "dari" natural here? |
| "Kekalkan Pelan Ini" | Natural for a button? |
| "menolak ke arah yang bertentangan" | Clear for two factors with opposite effects? |
| "Pelan Tindakan Kesihatan" and "Pelan Kesihatan" | Both are used. Choose one |
| "set ujian baharu" (administrator page) | Does it mean "unseen test data"? |
| "Lebihkan senaman" | Natural for "More exercise"? |
| All fixed warnings, the tour and the Privacy Notice | Meaning and tone |
| AI texts | They differ each time. Read some examples |

The spelling check cannot change numbers, the strength of an exercise, or words such as "jangan" and "doktor" (automated tests).

## 9. Performance

Without the AI's writing time, 100 requests each (200 for a new assessment), on a separate database with 20,000 log rows:

| Request | Median | 95% under | Slowest |
|---|---|---|---|
| New assessment with SHAP | 45.4 ms | 53.6 ms | 218.5 ms |
| What-If | 41.7 ms | 44.4 ms | 46.5 ms |
| Dashboard data | 8.5 ms | 10.8 ms | 12.2 ms |
| History, few results | 3.3 ms | 4.2 ms | 4.8 ms |
| History, 200 results | 14.9 ms | 18.5 ms | 22.6 ms |
| Health plan page | 4.4 ms | 5.8 ms | 8.7 ms |
| Administrator statistics | 18.4 ms | 20.7 ms | 22.2 ms |
| Activity log | 3.2 ms | 4.3 ms | 4.5 ms |

Real AI replies through the website:

| Text | Replies | Median | 95% under | Slowest | Tokens in / out (median) |
|---|---|---|---|---|---|
| Explanation, English / Malay | 20 / 14 | 0.8 / 1.0 s | 1.2 / 1.5 s | 1.5 s | 549 / 74, 714 / 96 |
| What-If, English / Malay | 15 / 22 | 1.0 / 1.3 s | 1.2 / 1.7 s | 1.8 s | 582 / 97, 747 / 129 |
| Care Navigator, English / Malay | 21 / 18 | 1.0 / 1.1 s | 1.5 / 2.1 s | 2.3 s | 525 / 121, 688 / 167 |
| Plan week, English / Malay | 18 / 20 | 20.1 / 21.4 s | 23.7 / 26.8 s | 28.1 s | 927 / 3,938, 1,346 / 4,387 |
| Spelling check, Malay | 22 | 0.8 s | 1.7 s | 2.5 s | 2,632 / 63 |
| Translation, half a week | 12 | 4.6 s to English, 8.6 s to Malay | | 10.6 s | about 1,600 / 1,085 to 1,685 |

Later weeks of a 30-day plan took 16 to 28 s, and the last short week 8 to 11 s.

**The earlier "503".** It was seen again once in normal use: a Malay week failed after 28.6 s. The AI answered, but its reply had the wrong shape. It is asked again only when 20 of the 45 seconds are left. So 86 more weeks were requested, 6 at a time: median 23 to 24 s, slowest 35.3 s, 3 wrong shapes, 1 failure. One of the two replies that were studied had a single wrong bracket, and that is now repaired. The other one had no evening tasks, so refusing it is right.

**The 45-second limit** was not reached in 124 replies. The slow replies earlier that day (one took 70 s) could not be repeated. There is no evidence for a longer limit, so it stays. *Try Again* works. Time limits, the second request, loading states and double clicks have automated tests.

## 10. Security and privacy

- **57 of 57 checks passed** on a running server: visitors, other people's data, roles, consent, sign-out, password reset, role change, deactivated account, last administrator, long and harmful input, and headers. Three more checks expected that reading your own saved results needs consent. That expectation was wrong: it is allowed on purpose and has its own test, and the website shows the results only after consent.
- 20 wrong passwords at once: 5 normal refusals and 15 blocked. Another account could still sign in. The AI limit stopped 11 of 65 fast questions.
- The activity log contains no email, name or health answer.
- The production build has no quick login, and none of the 4 test-account values. No unsafe HTML is used.
- Known vulnerabilities: npm 0. Python 1, `pillow 13.0.0` (CVE-2026-137940), without a listed fix. CardioXplain does not use the affected part.
- **Spelling check:** it sends only the texts of the plan week. The Privacy Notice did not mention it. It does now, so its version changed and **everybody is asked to accept the notice again**. Older records of consent were not changed.

## 11. Browsers, accessibility and installation

| Check | Result |
|---|---|
| 8 pages at 1120, 1366, 1440 and 1920 pixels, in Chrome, Edge and Firefox | No sideways scrolling, no cut-off text |
| 8 pages at 11 widths from 320 to 1920 pixels, in Chrome | No sideways scrolling after the fix. The table scrolls inside its card |
| First 18 Tab stops on 6 pages | All show a focus ring |
| Tour | No empty card between steps. Tab stays in the card, and Escape closes it and returns to the button |
| Reduced motion | No moving animation on the 3 pages checked |
| Names of controls, main heading, image text | Nothing missing |
| Clean installation with the README | Works: tables, first administrator, backend, `npm install` with 0 vulnerabilities, build |
| Demonstration from the clean copy | All 10 steps gave the numbers in `demo-guide.md`: 91% and 69%, 75% High, What-If Moderate |
| Without an AI key | Assessment, SHAP and What-If work with ready-made texts. Plan and chat show a clear message |

**Not checked:** a real screen reader, a real phone, Safari, a projector, and a very slow AI in the live demonstration (time limits are covered by tests). Edge and Chrome use the same engine. Automated checks do not show that the site meets an accessibility standard.

## 12. Open defects and limits

No critical or high defect is known.

| Severity | Item |
|---|---|
| Medium | A plan can still fail when the AI replies wrongly and slowly. The person can try again |
| Medium | No fluent speaker has checked the Malay |
| Medium | No clinician has checked the limits and warnings |
| Low | The dashboard shows tasks of an old plan made from simulated values without the note. The plan page shows it |
| Low | A refused translation leaves a step in the other language |
| Low | The spelling check is done by the same AI, so it can miss a mistake |

**Limits that stay:** the result means disease present now, not a forecast. Recall is 67.6%. The data is not Malaysian. Ages outside 30 to 65 are less reliable. Alcohol and exercise are only Yes or No. The effect of the smoking adjustment on accuracy is unknown.

**Blockers for a public website:** no HTTPS or permanent server, the database is used as `root`, no contact address and no way to delete or download your own data, no backup and no rule for how long data is kept, no legal or ethics check of sending health answers to DeepSeek, and the `pillow` item.

## 13. Documentation

Updated: README, CHANGES (#121), technical reference, requirements, evaluation summary, the audits, demonstration guide and readiness, and the report update list. Results from 2026-12-25 stay as dated history. The database tables did not change, so the ERD and data dictionary stay valid. Only the current version of the Privacy Notice changed.

One mistake was corrected in three documents: an administrator can give up their own role when another active administrator exists.

**For the FYP report**, see `report-update-list.md`. New screenshots are needed for Figures 3.27 to 3.31, among them 3.29 (result) and 3.30 (What-If), and for the Privacy Notice and the Malay dashboard. UC-300, UC-400, UC-500 and UC-1000 A1 need the listed text.

## 14. Before UAT and EV2

**UAT.** Formal UAT has not been conducted. On 2026-12-26 some people tried an older version (`uat-v2`), but their forms are not signed and collected here. The usability feedback behind Phase 20 came from one informal software tester. Before a session:

1. Approve this version, then update the UAT server.
2. Check that the tester documents name the new version and match its screens.
3. Use invented scenarios only, and let each tester accept the new Privacy Notice.
4. Ask a fluent speaker to read the list in part 8.

**EV2 demonstration.** Follow `demo-guide.md`. Run `demo.py reset` shortly before, because the older demo accounts have not accepted the new notice. If the AI is slow, use the plans that the reset made. If the internet fails, use the screenshots.

## 15. Proposed release steps

Nothing has been pushed, tagged or deployed.

1. Review this report.
2. Push the commits.
3. Create the tag `uat-v4`.
4. Build the pages and restart the UAT server.
5. Test one invented account there before anybody else uses it.

## 16. Addition: Phase 20.8, Plan History (2026-12-26)

The parts above describe Phase 20.7 and were not changed. After that report, one approved feature was added: plans of older results can be read again (CHANGES #122).

| Check | Result |
|---|---|
| Backend tests | 519 passed, 0 failed (`backend/tests/results.txt`) |
| Frontend tests | 273 passed, 0 failed, 27 files |
| Lint, `npm audit`, build | No lint errors, 0 known vulnerabilities, the build works |
| Browser journey of 17 steps | 17 of 17 in Chrome (English) and in Edge (Malay) |
| Firefox | A shorter journey: a plan without a record, another day, the result and back, the active plan. Passed |
| Layout | 6 pages, 8 widths from 360 to 1920 pixels, 2 languages. No sideways scrolling. One defect was found and fixed: two buttons in My History broke onto two lines on laptops |
| Keyboard | Every control on the two new pages can be reached and shows its focus ring |
| Account isolation | The plan of another person gives the same 404 as a missing plan, for reading and translating. Without sign-in: 401 |
| Read-only | An older plan cannot be ticked, extended or replaced. The server has no route for it |

Screenshots: `RUBRIC\phase-20-8` (outside this repository).

**Limits**

- Ticks are kept only in the browser where they were made. In another browser the progress is "Not available", never zero.
- A plan generated before this version and never ticked also shows "Not available", because no record exists.
- A new plan for the same result still replaces the earlier plan for good. The page says so before.
- While test data was made, one real plan request failed with the known "wrong reply" problem of part 12. Another wrong reply was repaired by the automatic second try.
- The new Malay texts have not been read by a fluent speaker. They are in `frontend/src/locales/ms.js` under "Plan History", with the changed warnings on New Assessment and the plan page.
- Release steps 1 to 4 of part 15 were done on 2026-12-26 after the review: pushed, tagged `uat-v4`, and the UAT server on this laptop was rebuilt and restarted. Step 5 (one invented account on that server) is still open.
