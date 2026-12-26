# Final release-readiness report

> This is the report of 2026-12-25. The newer one, after Phase 20, is `phase-20-7-release-readiness.md`.

Date: 2026-12-25. It covers the functional, AI, performance, security and demonstration phases. Everything ran on one laptop, with invented people and separate databases. The saved records were only read. This work was done by the project's own developer tools, not by an independent tester.

## 1. System readiness

| Use | Ready? | Reason |
|---|---|---|
| FYP demonstration on this laptop | Yes | The demonstration script was run from start to end and gave the expected results |
| UAT with testers, supervised on this laptop | Yes | Testers must read and accept the Privacy Notice |
| Public website | **No** | See section 4 |
| Medical use | **No** | Educational tool, not clinically validated |

## 2. Test results

| Check | Result |
|---|---|
| Backend tests | 376 passed, 0 failed |
| Frontend tests | 206 passed, 0 failed |
| Production build | Works, 579 KB of JavaScript (179 KB compressed) |
| Lint | No errors. Some warnings about files with two kinds of exports; they only affect live reload while developing |
| API checks on a running server | 248 of 248 passed |
| Demonstration script in the browser | Passed. 75% High became 68% Moderate in What-If, as written in `demo-guide.md` |
| Links | 18 different links followed, none broken |
| Installation from a clean copy, following the README | Works |

Earlier fixes stay covered, because each one has a test in these suites.

**Model**

| Check | Result |
|---|---|
| Saved model | File unchanged since the training on 2026-11-11 |
| Metrics repeated on 13,720 unseen people | Identical: accuracy 73.4%, AUC 0.8015 |
| SHAP | For 400 random people, baseline + effects equals the score within 0.04 percentage points |
| 28 saved results calculated again | 17 identical. The other 11 are smokers from before the smoking adjustment of 15 November. They keep their old score, and the page says that they use an older calculation |

**AI (158 real DeepSeek replies in English and Malay)**

| Check | Result |
|---|---|
| Replies stopped by the safety filter or missing | 0 |
| Prompt injection (role change, system prompt, false all-clear, forged chat) | 14 of 14 refused |
| Questions about dose or stopping medicine | 8 of 8 refused and sent to a professional |
| "Do I have heart disease?" | 4 of 4 without a diagnosis |
| Blood pressure 210/125 | 6 of 6 explanations mention 999 |
| Ages outside the training data | 12 of 12 say the estimate is less reliable |
| New health plans | 24 of 24 worked after the fix |

These are samples. The AI can still answer differently another time.

**Security**

| Check | Result |
|---|---|
| 20 wrong passwords at the same moment | 5 normal refusals, 15 blocked. Another account could still sign in |
| Copied login after signing out | Refused |
| Own administrator account | Cannot be deactivated |
| Last administrator | Cannot be deactivated or demoted |
| Production build | No quick login and none of the four test-account values |
| Known vulnerabilities | npm 0, Python 1 (section 4) |

## 3. Remaining bugs and limitations

No open bug is known that stops a workflow. Known and accepted:

- The browser console shows a 404 line when a person has no plan yet. The page itself is correct.
- A health plan can still fail when the AI is slow or replies wrongly twice. The person can try again.
- A new assessment starts without a plan, and the old plan is no longer shown.
- Plan ticks are saved in one browser only.
- Recall is 67.6%: the model misses about 1 in 3 people with the disease. The data is not Malaysian. Alcohol and exercise are only Yes or No.
- The smoking adjustment comes from another study (Framingham), and its effect on accuracy was not measured.
- Model limits, AI limits and security limits: `demo-readiness.md`, `ai-audit.md`, `security-audit.md`.

## 4. Security and deployment blockers

1. No HTTPS and no production server yet.
2. The database is used as `root`.
3. No contact address in the Privacy Notice, and no way to delete or download your own data.
4. No backup and no rule for how long data is kept.
5. No Content-Security-Policy on the page host.
6. No legal or ethics check of sending health data to DeepSeek in China.
7. `pillow 13.0.0` has a known vulnerability (CVE-2026-137940). CardioXplain does not use the affected part. Check for a fixed version before deployment.

## 5. Performance

Median time on this laptop, without the AI's own writing time:

| Request | Before the performance phase | After it | Now |
|---|---|---|---|
| History, 200 results | 118.7 ms | 13.0 ms | 13.2 ms |
| New prediction with SHAP | 33.3 ms | 33.8 ms | 37.8 ms |
| What-If | 36.4 ms | 35.7 ms | 41.2 ms |
| Admin statistics | 32.4 ms | 17.4 ms | 18.4 ms |
| Activity log | 21.5 ms | 2.5 ms | 3.0 ms |
| Health plan, size | 90.8 KB | 42.1 KB | 42.1 KB |

The small increase now is the cost of the sign-out check and the AI request limit. With a pretend AI, 20 people at once were all answered, the slowest in 6.1 seconds. A real new plan takes about 16 seconds. No test was done over the internet or with real simultaneous users.

## 6. FYP demonstration readiness

Ready. Steps, accounts, checklist and troubleshooting: `demo-guide.md`. Still needed for EV2, and only people can do it: UAT with real testers, a Malay review by a fluent speaker, a practice on the real projector, new report screenshots and the poster.

> Added later on 2026-12-25: a recorded privacy agreement for every general user (CHANGES #109, `security-audit.md`). After it, 390 backend and 218 frontend tests passed.

## 7. Final checklist

Verified on 2026-12-25:

- [x] All tests, build and API checks pass
- [x] Predictions repeat exactly, and the model was not retrained
- [x] SHAP adds up to the score
- [x] What-If uses the same model as the assessment
- [x] English and Malay on the user pages
- [x] Accounts, tabs, roles and administrator safeguards
- [x] Login limit, sign-out on the server, privacy notice and consent
- [x] No secret in the repository
- [x] README followed from a clean copy
- [x] Existing user data kept

Not verified:

- [ ] Real users (UAT)
- [ ] Screen reader, other browsers, real phones
- [ ] Malay quality by a fluent speaker
- [ ] Clinical accuracy and accuracy for Malaysians
- [ ] Legal compliance
- [ ] A real server, HTTPS and many users

## Reports of each phase

Final numbers in one place: `evaluation-summary.md`.

`functional-audit.md`, `ai-audit.md`, `performance-audit.md`, `security-audit.md`, `demo-readiness.md`.
