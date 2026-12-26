# Requirements, updated

Date: 2026-12-25, updated 2026-12-26. This updates Tables 3.13, 3.14 and 3.15 of the EV1 report. "Changed" means that the text in the report must change.

"Built" means that the function exists and has automated tests. It does not mean that real users have accepted it. Formal UAT results do not exist yet.

## Functional requirements

| ID | Requirement | User | Status | Change to the report |
|---|---|---|---|---|
| FR01 | Registration and login. The system shall let the public register with a name, email and password after accepting the Privacy Notice, sign in and sign out. Administrator accounts are created by an administrator. Access depends on the role. | All | Built | Changed: consent and sign-out |
| FR02 | Risk factor form. The system shall accept age, gender, height, weight, blood pressure, cholesterol, glucose, cigarettes per day, drinks per week and exercise minutes per week, and calculate BMI. "I don't know" is allowed for blood pressure, cholesterol and glucose, and the result is marked as estimated. | General user | Built | Same |
| FR03 | Risk prediction. The system shall show a percentage and a category (Low, Moderate, High) from the XGBoost model with the Framingham smoking adjustment. | General user | Built | Changed: smoking adjustment |
| FR04 | SHAP explanation. The system shall show the main factors in each direction, and the effect of all 12 features, largest first, starting at the model baseline. | General user | Built | Changed: baseline, main factors first |
| FR05 | Plain-language explanation. The system shall show an AI explanation based on the result and the main factors. It shall check the text, and show a ready-made text when the AI fails or the check fails. | General user | Built | Changed: check and fallback |
| FR06 | What-If simulator. The system shall let the user change cigarettes, drinks, exercise and weight, and compare both estimates with an explanation. | General user | Built | Same |
| FR07 | Prediction history. The system shall save each result and show the results and their trend. A result that has a health plan links to it. | General user | Built | Same |
| FR08 | Care Navigator. The system shall answer questions about heart health, and show emergency or crisis contacts when needed. | General user | Built | Changed: emergency answers |
| FR09 | Model performance monitoring. The system shall show the test metrics, usage numbers, AI reliability and the activity log. | Administrator | Built | Changed: usage and log |
| FR10 | User management. The system shall let an administrator create accounts, change roles, activate or deactivate accounts and reset passwords. It shall protect the administrator's own account and the last active administrator. | Administrator | Built | Changed: protection rule |
| FR11 | Health Action Plan. The system shall create a 7-day or 30-day plan with morning, afternoon and evening tasks that can be ticked. It shall use the saved assessment only, never simulated values, and add fixed safety warnings that do not depend on the AI. Plans of older results shall stay readable but not changeable. | General user | Built | Changed: source of the values, fixed warnings, Plan History |
| FR12 | Privacy consent. The system shall record which version of the Privacy Notice each general user accepted and when. It shall refuse health input and AI requests until the current version is accepted. | General user | Built | New |
| FR13 | Language. The system shall work in English and Bahasa Melayu, including AI texts and saved explanations and plans. | All | Built. No fluent reviewer has checked the Malay yet | New |
| FR14 | Protection against misuse. The system shall limit wrong passwords, registrations and AI requests, and end a session on the server at sign-out. | All | Built | New |
| FR15 | Guided tour. The system shall offer general users an optional tour of six steps after consent. It shall never start by itself, and ask first when typed input would be lost. | General user | Built | New |

## Non-functional requirements

| ID | Category | Criteria | Evidence | Status |
|---|---|---|---|---|
| NFR01 | Performance | Prediction and SHAP within 5 seconds | Median 45.4 ms (200 requests) on this laptop, without the AI | Met on this laptop |
| NFR02 | Performance | Explanation within 10 seconds, or the ready-made text. **Add:** a plan week within 45 seconds, or a clear message | On 2026-12-26: an explanation 0.8 to 1.0 s, at most 1.5 s. A plan week about 20 s, at most 35 s, and 2 of 124 replies ended in the "unavailable" message | Met on this laptop. A plan can still fail |
| NFR03 | Usability | A general user finishes an assessment within 5 minutes without help | Needs UAT | **Not tested** |
| NFR04 | Security | Signed tokens and roles. **Add:** scrypt password hashes, attempt limits, sessions ended at sign-out, consent check on the server | `security-audit.md`, 31 security and 14 consent tests | Met in tests. Not an independent penetration test |
| NFR05 | Reliability | No crash during testing, and errors shown as messages. **Add:** the score still works when the AI is down | 519 backend and 273 frontend tests | Met in tests |
| NFR06 | Scalability | New modules can be added with small changes | Separate route and service files | Design argument, not measured |
| NFR07 | Maintainability | Model, SHAP, AI, server and website are separate and documented | Folder structure, tests, this documentation | Met by design |
| NFR08 | Compatibility | Chrome, Firefox and Edge on desktop | The same 16 automated steps passed in all three on 2026-12-25 (`evaluation-summary.md`, part 1). The full user journey again on 2026-12-26 | Met at 1120 to 1920 pixels on this laptop |
| NFR09 | Ethical | AI texts are educational and send people to a professional. **Add:** automatic checks on AI text | 158 real replies checked in the AI audit | Met in samples. Mistakes can remain |
| NFR10 | Accessibility | The public can use it without medical knowledge. **Add:** English and Malay | Needs UAT. No screen reader test was done | **Not proven** |
| NFR11 | Privacy (new) | Name, email, account number and password are not sent to the AI provider. Consent is recorded | Automated tests on the requests to the AI | Met in tests. No legal check was done |

## Constraints and limitations

| ID | Updated text |
|---|---|
| CL01 | The model uses only the Kaggle dataset, and smoking uses two numbers calculated from Framingham teaching data. The data is not Malaysian. The training ages are 30 to 65, but the form accepts 18 to 100. |
| CL02 | **Must change.** The report says "No real-time patient data is collected or processed by the system", but its next column says that user inputs are stored. The system does store health answers, and it sends some to DeepSeek. Correct text: "No hospital or clinic data is used. Health answers entered by users are stored for their own history, and some are sent to DeepSeek with their agreement. They are not used to train the model." |
| CL03 | The explanations, plans, chat and translations need DeepSeek and the internet. The score and SHAP do not need DeepSeek. |
| CL04 | The system is a web prototype for desktop browsers. It has only run on one laptop. |
| CL05 | One developer and limited time. No change needed. |
| CL06 (new) | The estimate is about disease being present now. It is not a 10-year risk, not a diagnosis and not clinically validated. |
