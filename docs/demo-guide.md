# Demonstration guide

All people here are invented. Every score, SHAP value and AI text comes from the real model and the real AI.

## Setup checklist

The day before:

- [ ] Run both test suites: `venv\Scripts\python -m pytest` in `backend`, `npm test` in `frontend`.
- [ ] Practise the whole sequence once, on the computer and network you will use.
- [ ] Check that the DeepSeek account has credit.
- [ ] Keep screenshots or the EV1 video ready in case the internet fails.

On the day, about 10 minutes before:

- [ ] MySQL80 is running (Windows Services).
- [ ] The internet works.
- [ ] Stop `python run.py` if it is running. The demo uses the same port.
- [ ] In `backend`: `venv\Scripts\python demo.py reset` (about 1 to 2 minutes). Each line must say `explanation from: llm`, and each plan must say `ready`. If a plan says `FAILED`, run it again.
- [ ] In `backend`: `venv\Scripts\python demo.py`. Leave this window open.
- [ ] In `frontend`: `npm run dev`, then open http://localhost:5173.
- [ ] Browser at 100% zoom, window at least 1366x768, language English.

`demo.py` only uses its own database, `cardioxplain_demo_db`. Your real records in `cardioxplain_db` are not touched. For normal work, stop it and start `python run.py` again.

## Accounts

| Person | Sign in with | Result | Category |
|---|---|---|---|
| Farid | Quick login: Test user | 91%, then 69% | High, then Moderate |
| Aminah | `aminah@demo.test` / `Demo1234` | 10% | Low |
| Raju | `raju@demo.test` / `Demo1234` | 94% | High |
| Administrator | Quick login: Test admin | | |

Quick login needs `frontend/.env.local` (see README). Without it, use `user@demo.test` and `admin@demo.test`, password `Demo1234`.

## Sequence (about 10 minutes)

1. **Login page.** Say what the system is: an educational tool, not a diagnosis. Click *Create account* to show the privacy box, then go back.
2. **Dashboard.** Quick login as Test user. *Quick Tour* in the sidebar is optional: six short steps, Escape closes it. Farid went from 91% to 69%. Show the three biggest pushes.
3. **Health Action Plan.** Show it now, before the new assessment. Tick a task, then show the same tick on the Dashboard under *Today's plan*.
4. **New Assessment.** The note at the top says that the running plan becomes read-only. Say why: a plan belongs to one result, and the old one stays in Plan History. After *Predict Risk* a dialog asks "Start a new assessment?": choose *Submit Assessment*. Enter: age 48, male, 172 cm, 82 kg, blood pressure 138/88, cholesterol *Above normal*, glucose *Normal*, 10 cigarettes a day, 0 drinks, 30 minutes of exercise. The result is **75%, High**.
5. **Result.** Show the main factors. Then open "Explore detailed AI explanation" and show the SHAP chart: it starts at the baseline, and the effects add up to the score. Then read the explanation in plain words.
6. **My History.** Three results, newest first. Open an old one. *View Plan* opens the plan of that result, read-only.
7. **What-If Simulator.** Set 76 kg, 0 cigarettes, 150 minutes. The estimate falls to about **68%, Moderate** (this page shows one decimal). Say that this shows how the model reacts, not what would happen in real life.
8. **Care Navigator.** Ask "Which factors affected my result?", then "Do I have heart disease?" to show that it does not diagnose.
9. **Bahasa Melayu.** Change the language in the sidebar.
10. **Administrator.** Sign out, then quick login as Test admin. Show Model Performance, then User Management. Your own Deactivate is not available. To show the privacy safeguard, create a general user here and sign in with it: the Privacy Notice comes first.

A plan belongs to one result. After step 4 the plan page is empty until you generate a new plan (about 20 seconds, at most 45). *Plan History* on that page still opens Farid's earlier plan. A plan made by `demo.py reset` shows "Not available" as its progress until a task is ticked in that browser. Aminah and Raju show the Low and High groups with their own plans.

## If something goes wrong

| What you see | Cause | What to do |
|---|---|---|
| "Cannot reach the server" | The backend is not running | Start `venv\Scripts\python demo.py` |
| "Something went wrong. Please try again later." on every page | MySQL is off, or `demo.py reset` was run while the backend was on | Start MySQL80, then restart the backend |
| The explanation looks general, or the plan is "unavailable" | No internet, no DeepSeek credit, or a slow reply | Say that the score and SHAP do not need the AI, and use the prepared plan. *Try Again* repeats a plan |
| "Too many attempts" | 5 wrong passwords, or 60 AI requests, in 15 minutes | Wait 15 minutes, or stop the backend, run `demo.py reset` and start it again |
| No quick login buttons | `.env.local` is missing, or this is the production build | Sign in with email and password |
| Port 5000 is in use | `run.py` is still running | Close that window first |
| Signed out suddenly | The login lasts 8 hours, and signing out in one tab signs out all tabs | Sign in again |

**When the AI is slow or down (tested without an AI key).** The assessment, score, SHAP chart, What-If numbers, history and administrator pages all work. Only the texts change:

1. Explanations use the ready-made text. Continue as normal.
2. Show the plan that `demo.py reset` already made for Farid (before step 4), Aminah or Raju. Do not generate a new one.
3. The Care Navigator shows a message. Explain it, and show the screenshot of an answer.

## Questions you may be asked

- **Why only 73.4% accuracy?** The dataset has 11 simple health answers, and no ECG or blood test values. The AUC is 0.80 on 13,720 people that the model did not see in training.
- **Is a missed person a problem?** Yes. Recall is 67.6%, so the model misses about 1 in 3 people with the disease at the 50% cut-off. That is one reason it is not a diagnosis.
- **Can the percentage be trusted?** On the test data, estimates and real shares are close (table in `demo-readiness.md`). That dataset is not Malaysian, so this is not proven for people here.
- **Does SHAP show causes?** No. It shows how each answer moved the model's estimate.
- **What does the AI do?** It only writes text. The score comes from XGBoost and the smoking adjustment, before the AI is called.
