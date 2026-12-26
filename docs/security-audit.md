# Security and data privacy audit

Date: 2026-12-25. This was a review of the project's own source code with automated tests and live checks on this laptop. It used separate databases and invented people. It is not an independent penetration test, and it does not show that the system is fully secure or complies with any law (for example the Malaysian PDPA).

## Findings and fixes

| # | Severity | Finding | Root cause | Fix |
|---|---|---|---|---|
| 1 | High if deployed | Debug mode was always on. Anyone who reached an error page could try to run code on the server. | `debug=True` was written in `run.py`. | Off unless `.env` has `FLASK_DEBUG=1`. |
| 2 | High if deployed | The server started with the example `SECRET_KEY`, which is public. With it, anyone can make a valid administrator login. The key in use here is a random 64-character one. | Only an empty key was refused. | The example value and keys under 32 characters are refused. |
| 3 | High | Passwords could be guessed without a limit. | No limit existed. | 5 mistakes per account and address, and 50 per address, in 15 minutes. A stranger at another address cannot lock the owner out. |
| 4 | Medium | After signing out, a copied login still worked for up to 8 hours. | Sign-out only cleared the browser. | Each login has its own number, and sign-out ends it on the server. |
| 5 | Medium | A database error wrote the row to the server log: health values, or the email and password hash. | Default error text of the database library. | Values are hidden; the error itself stays. |
| 6 | Medium | People were not told that health answers go to DeepSeek, and did not agree to it. DeepSeek's terms (3.3) require both. | There was no notice. | A Privacy Notice in English and Malay, links on the login page, assessment form and every footer, and a required box when creating an account. The server refuses an account without it and logs the acceptance. |
| 7 | Medium | `.env.example` sent new installations to an unofficial AI server, which would receive the health data. | An old setting was left in the example. | The official DeepSeek address. |
| 8 | Medium | One account could send unlimited AI requests, which cost money. Registration had no limit either. | No limit existed. | 60 AI requests per account and 30 registrations per address in 15 minutes. |
| 9 | Low | Contact details typed in the chat went to DeepSeek. | Questions were sent as typed. | Emails, MyKad numbers and Malaysian mobile numbers are removed first. |
| 10 | Low | Old health plans could show an image or link written by the AI, which could contact another website. | That one place had no list of allowed elements. | Images and links are not shown. |
| 11 | Low | API replies had no protection against framing or wrong content types. | Headers were missing. | `X-Frame-Options` and `X-Content-Type-Options` added. |

The attempts and ended sessions are in a new table, `security_events`. It holds fingerprints, not emails or addresses. It was added to the real database with `init-db`. The number of rows in every existing table was the same before and after.

## Checked, with no problem found

| Area | Evidence |
|---|---|
| Roles | A test reads the real list of endpoints. Each one, except login, registration and the start message, refuses a missing login (401) and the wrong role (403). |
| Other people's data (IDOR) | Another account gets 404 or an empty list for results, translations, simulation and plan. |
| Administrator safeguards | You cannot deactivate yourself. The last active administrator cannot be removed or demoted, also when two requests come at the same moment. |
| SQL injection | All queries use SQLAlchemy parameters. Injection texts in the login form are treated as text. |
| XSS | React escapes text, no page inserts raw HTML, and AI text can only use a short list of elements. |
| CSRF | The login is sent in a header, not a cookie, so another website cannot send it. Only the project's own address may read the API. |
| Prompt injection | All 14 attempts were refused in the AI audit (`docs/ai-audit.md`). The AI gets no data of other people and cannot change anything, so the effect of a success would be limited to the reply. |
| Secrets | The current `SECRET_KEY` and AI key are in no commit. `.env` and `.env.local` were never committed. |
| Quick login | The production build has no quick-login box and none of the four test-account values. |
| Logs | Activity logs hold account and result numbers only. No password or token was found in the test server's log. |
| Tabs and saved data | Tests from the functional audit pass: no page of one account shows for another. API replies are not stored by the browser. |

## What DeepSeek receives

No name, email, account number or password (tested). It receives the estimate, category, three main factors with their values, and habits for an explanation; the changed values for What-If; weight and BMI as well for a plan; and the question, recent chat, category and three factors for the Navigator. Since 2026-12-26 a Malay plan week is sent once more for a spelling check: only its own texts, no health values, name or account. The Privacy Notice says so, and its date changed, so everybody is asked to accept it again. Each is used in the text, so nothing more was removed.

DeepSeek's own privacy policy says it does not cover people who use other companies' apps built on its service. How long DeepSeek keeps this data, and whether it uses it for training, could not be confirmed for this kind of use.

## Dependencies

- npm: 0 known vulnerabilities (`npm audit`).
- Python: 1. `pillow 13.0.0`, CVE-2026-137940, a crash in its ImageMath part. It is only installed for charts during model training, and CardioXplain does not use ImageMath or open images from users. The tool lists no fixed version. Check again before deployment.

## Test evidence

- 31 new backend tests (`backend/tests/test_security.py`) and 6 new frontend tests (`frontend/src/privacy.test.jsx`). 16 of the backend tests failed before the fixes. The other 15 confirm protection that already worked.
- All tests: backend 371 passed, frontend 205 passed.
- Live: 20 wrong passwords at the same moment gave 4 normal refusals and 16 blocks. A token copied before sign-out was refused afterwards. 248 of 248 API checks passed.

## Privacy consent (added 2026-12-25, CHANGES #109)

At the time of the audit, older accounts and accounts made by an administrator had no recorded agreement. Now:

- The table `privacy_consents` keeps the account, the version of the notice and the time. Rows are only added. No agreement was filled in for anybody.
- Without an agreement to the current version, the server refuses all 7 requests that take health answers or use the AI (403). Nothing is saved or sent to DeepSeek.
- The website shows the notice in place of the user pages, in English or Malay. Signing in, signing out, the notice and the language menu still work. The server still lets people read their own saved results, but the website shows them only after accepting.
- An administrator cannot accept for someone else. A page with an older version of the notice cannot record an agreement.
- Tests: 14 in `test_privacy_consent.py` and 12 more in `privacy.test.jsx`. With the server check switched off, 3 of them fail. Also tried in the browser with an account made by an administrator.

This records what a person agreed to. It does not show that the project follows any privacy law.

## Remaining deployment blockers

These must be solved before the website is public:

1. No HTTPS and no production server. `python run.py` is a development server.
2. The database is used as `root`. Make a separate account (see README).
3. No contact address in the Privacy Notice, and no way for a person to delete or download their own data.
4. No backup and no rule for how long data is kept.
5. The web server that will host the pages must add a Content-Security-Policy and refuse framing.
6. A lawyer or the university must check the notice and the transfer of health data to China.

## Remaining limits

- Administrators are not asked to accept, because they cannot enter health information or use the AI. They are asked if they become a general user.
- There is no button to withdraw an agreement.
- Email addresses are not verified, and registration says when an email is already used.
- There is no two-step login and no "forgot password".
- The login is kept in the browser's local storage, so a future XSS bug could read it.
- An attacker with many addresses gets 5 guesses per address. Behind a proxy, `TRUSTED_PROXIES` must be set, or everyone shares one address.
- Names and home addresses typed in the chat cannot be recognised.
