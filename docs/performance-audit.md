# Performance audit

Date: 2026-12-25. Every number was measured on the development laptop, with a throwaway database, invented users and the same scripts before and after. The prediction model, SHAP code, thresholds and design did not change.

## Method

- API: each endpoint called repeatedly in-process, with users who have few results, one user with 200 results, and 20,000 log rows. The AI was replaced by a fake for these runs.
- Load: 4, 12 and 20 people asking the Care Navigator at the same moment, with a fake AI that takes 3 seconds.
- Browser: production build in Chrome, 4x slower CPU and a limited network (1.1 MB/s, 60 ms).
- AI: the real DeepSeek model, with timing and token counts. The samples are small.

## Bottlenecks, root causes and fixes

| # | Bottleneck | Root cause | Fix |
|---|---|---|---|
| 1 | History was slow for long histories. | One extra query per result, to load its SHAP values. | They come in the same query. |
| 2 | When 20 people asked the AI together, 6 got no answer and another page waited 5 s. | Only 4 AI threads, so waiting in the queue used up the 10 s limit. Each request also kept its database connection during the AI wait. | 16 threads for short replies and 8 for plans. The connection is released before the wait. |
| 3 | A plan was sent twice in one reply. | The stored text and the calendar hold the same plan. | The text is sent only for old plans without a calendar. |
| 4 | Translating a plan week took about 13 s. | One long AI reply. | Two halves at the same time. If one half fails, nothing is saved. |
| 5 | A whole plan was sometimes refused. | One task out of 63 had the label "hydrate" instead of "hydration". | Known synonyms are corrected. An unknown label becomes "habit". The task text is not changed. |
| 6 | Typing got slow in a long Navigator chat. | Every earlier answer was drawn again for each letter. | An answer is drawn once. |
| 7 | A new result was loaded twice. | The prediction reply had no date. | The reply has the date. |
| 8 | Admin statistics and logs were slow with many logs. | Five separate counts, and a sort of the whole table. | One pass for the AI counts. Logs are read by primary key. |
| 9 | Logos were larger than needed. | PNG files. | Lossless WebP with identical pixels. |

Two caching risks were fixed as well. API replies now say `Cache-Control: no-store`, so the browser keeps no copy of health data. A translation that is still running is no longer shared with another account that signs in on the same tab.

## Before and after

| Measurement | Before | After |
|---|---|---|
| History, 200 results | 118.7 ms, 202 queries | 12.7 ms, 2 queries |
| History, few results | 4.6 ms, 7 queries | 2.4 ms, 2 queries |
| Load a health plan | 90.8 KB | 42.1 KB |
| Admin statistics (20,000 logs) | 32.4 ms | 17.2 ms |
| Admin logs (20,000 logs) | 21.5 ms | 2.6 ms |
| 12 people asking the AI: slowest answer | 9.0 s | 3.1 s |
| 20 people asking the AI | 14 answered, slowest 15.0 s | 20 answered, slowest 6.1 s |
| 20 people asking the AI: another page | 5.0 s | under 0.1 s |
| Translate one plan week (2 weeks, real AI) | 13.0 s | 8.0 s |
| Typing with 12 answers in the chat (slow CPU) | 33.5 ms | 8.2 ms |
| Requests after pressing Predict Risk | 2 | 1 |
| Images on a signed-in page | 70 KB | 55 KB |
| Prediction (one model run) | 2.0 ms | 2.0 ms |
| SHAP | 21.4 ms | 21.5 ms |
| Dashboard shown, median of 7 (slow CPU and network) | 1277 ms | 1256 ms |
| History page shown, median of 7 | 942 ms | 945 ms |

The last four rows did not change in a meaningful way.

## Tried or considered, and not used

| Idea | Finding |
|---|---|
| Ask the AI for fewer tasks and steps | No saving: 4,557 output tokens against 4,463. |
| Keep the simulator chart from drawing again while typing | No gain in total (34 ms against 32 ms on the slow CPU), because most of the time is browser layout. Reverted. |
| Keep one connection object for DeepSeek | 0.30 s against 0.31 s. |
| Store predictions in the browser | Not needed, and old results or private data could show. |
| Split the JavaScript per page | First text already shows after about 0.45 s on the limited network. The gain is small and pages could flicker. |

## Tests

Backend 340 passed and frontend 199 passed, including 17 new performance tests (`backend/tests/test_performance.py`, `frontend/src/performance.test.jsx`). Each one was seen failing without its fix, except the check that a task without a label is still refused, which guards existing behaviour.

## Remaining limits

- A new health plan still takes about 16 s, because the AI writes about 4,400 tokens. The page shows progress during the wait.
- Admin statistics still read the whole log table. An index would help with far more logs, but needs a database change.
- The backend needs about 3.5 s to start, mostly for loading SHAP.
- All numbers come from one laptop. A server will give other numbers.

## Measured again on 2026-12-26 (Phase 20.7)

The code of the API did not get slower in a way that matters. The table, the AI times and the cause of the earlier "503" are in `phase-20-7-release-readiness.md`, part 7. The results above stay as they were measured on 2026-12-25.
