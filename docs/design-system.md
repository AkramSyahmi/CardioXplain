# CardioXplain design system

**Make CardioXplain look like a more polished version of itself, not a different product.**
Change something only when it clearly helps usability, accessibility, hierarchy, consistency, readability or maintenance.

Every shared value lives in `frontend/src/styles/tokens.css`. This page explains when to use which.

## What must stay

- Logo, blue `#2155f5`, Manrope font. The cyan exists only inside the logo image.
- Pill buttons, black active menu item, rounded fields (18px) and cards (32px).
- Dark slate risk cards, tick gauge, SHAP bars (orange raises, green lowers), pastel quick actions.
- Equal-height cards side by side (except the desktop dashboard, see "Dashboard" below), 3D heart on the desktop login page.
- **Quick-login box** (`.quick-login`, dev only): do not change it. It has its own fixed sizes and reads `--panel`, `--ink`, `--ink-2`, `--line`, `--blue-soft` and `--r-md`, so changing one of those values changes the box too.

## Where styles live

| File | Holds |
|---|---|
| `styles/tokens.css` | all shared values |
| `styles/base.css` | plain HTML elements, `.card`, `.btn`, `.chip`, tables, icon circles |
| `styles/forms.css` | fields, errors, Yes/No pills |
| `components/*.css`, `pages/*.css` | one component or page |
| `styles/desktop-spacing.css` | desktop overrides, loaded last |

## Colours

| Group | Tokens |
|---|---|
| Surfaces | `--ground #f5f7fa` page, `--tile #fff` card, `--panel #f5f6f8` quiet area, `--tile-quiet #e9edf5` dashboard number tiles, `--panel-quiet #f1f3f7` items inside dashboard cards (both desktop only), `--night #0f1216`, `--slate #0f172a to #1e293b` |
| Text | `--ink #101317`, `--ink-2 #5b636e`, `--ink-3 #646c78`, `--on-dark #d5dae1`, `--on-dark-2 #a7b0bb` |
| Lines | `--line #e2e6eb`, `--line-2 #d5dae1`, `--line-button #c9ced6`, `--field-line #868f9c` |
| Actions | `--blue #2155f5`, `--blue-dark #1442cc` hover, `--blue-soft #e5ecff` |
| Menu | `--nav-text`, `--nav-hover`, `--nav-active` (= `--night`), `--nav-active-text` |
| Pastels | `--sky #cfe6f3`, `--sage #dceccf`, `--butter #f7e7a8`, `--lavender #e2daf6` |

Disabled buttons use 55% opacity, not a separate colour.

### Same colour, different meaning

Some values below are equal. Keep the groups apart: "Low risk", "this factor lowers the estimate" and "saved" are three different messages.

| Meaning | Tokens | Used for |
|---|---|---|
| System message | `--info-soft`, `--success*`, `--warning-soft`, `--error*` | notices, form errors, account status, Deactivate |
| Risk category | `--risk-low*` `#2fae6b`, `--risk-mod*` `#e6a31e`, `--risk-high*` `#f0643c` | risk chips, gauge, chart bands |
| SHAP direction | `--xai-up*` `#f0643c`, `--xai-down*` `#2fae6b`, `--xai-minor`, `--xai-baseline` | factor bars and their numbers |
| Compared with before | `--change-lower*`, `--change-higher*` | trend chip, simulator result |
| Estimated, not measured | `--estimated-ink`, `--estimated-soft`, `--estimated-icon` | "I don't know" values |

- The backend decides the category (Low 0-39, Moderate 40-69, High 70+). Never work it out again in the frontend.
- In the health plan, colour shows the **time of day** (`.time-morning`, `.time-afternoon`, `.time-evening`). The kind of task (Meal, Hydration, Workout, Sleep, Habit) is a plain text tag with no colour.
- `RiskGauge.jsx` repeats the three risk colours as numbers for its gradient. A test fails if they stop matching.

## Text

| Role | Size and weight |
|---|---|
| Page title (`h1`) | 2.2-3.6rem, 800 (desktop 2.2-2.6rem) |
| Section and card title (`h2`, `.card-title`) | 1.3rem / 1.2rem, 700 |
| Smaller heading (`h3`, `h4`) | 1.1rem / 1rem, 700 |
| Body, inputs, buttons | 1rem; buttons 700 |
| Explanation text | `--text-lead` 1.1rem |
| Labels, menu, notices | `--text-label` 0.95rem; field labels 1rem |
| Supporting text, table headings, disclaimers | `--text-md` 0.9rem |
| Chips, legends | `--text-sm` 0.85rem |
| Captions, axis labels | `--text-xs` 0.82rem (0.85rem on desktop); the "You" marker is 0.75rem |
| Big numbers | `--text-metric` 2.2rem, 800; main risk 3.2rem; gauge 5rem |

Numbers in tables and metrics use equal-width digits.

## Space, size, radius

- `--page-pad` 32px (16px on phones), `--card-gap` 16px (20px from 1440px), `--card-pad` 24px.
- Inside components use 4, 8, 12, 16, 20, 24 or 32px. Older code also has 6, 10, 14 and 18px; leave those alone unless you are already changing that component.
- Control heights: `--h-sm` 36 card links, `--h-compact` 40 table rows, `--h-md` 44 default, `--h-lg` 48 fields and main buttons, `--h-xl` 52 form submit.
- Radius: `--r-xl` 32 cards, `--r-lg` 24 tiles, `--r-md` 18 fields and notices, `--r-sm` 10, `--r-xs` 8, `--pill`. The desktop dashboard uses 20 / 18 / 14 for the first three, slightly bigger small text and 40px small buttons.
- Depth: desktop is flat. White cards use the 1px `--hairline` edge; dark and pastel cards have no shadow. Only the dialog and pop-up help keep a soft shadow. Phones still use `--card-shadow` and `--shadow`. Do not put an outlined card inside another one.
- Breakpoints: 420, 560, 720, 820 (login), 1024 (login), 1100 (tab bar becomes sidebar), 1280 (full sidebar), 1366, 1440, 1600.

## Dashboard (desktop)

Styled after apple.com. The values were measured on apple.com/store on 2026-12-23. All rules are in section 10 of `styles/desktop-spacing.css`, under `.dash`. Other pages still use the flat look.

| Part | Value |
|---|---|
| Page | `#f5f5f7` |
| Cards | white, no edge, 28px corners, 20px apart |
| Shadow | `2px 4px 12px` black at 8%; 16% on hover |
| Hover | grows to 1.01 over 0.3s, only on cards that are links; off when the user asks for less motion |
| Text | `#1d1d1f`; quieter text `#515154`, darker than Apple's `#6e6e73` so small text is easy to read |
| Width | content stops at 1680px and is centred, with at least 24px on each side |
| Trend and today's plan | the plan is at least as tall as the trend card and grows with its tasks; opening it never resizes the trend card |
| Sections | 20px between cards, 48px before the quick actions and before the footer |
| Padding | 24px inside every white card, 32px from 1440px |
| Buttons on white | grey pill without an outline |

Order: the score and why (navy panel), the trend beside today's plan, recent results, quick actions. When there is no plan for today, the trend takes the whole row and the plan becomes one line under it.

Not copied from Apple: the logo, brand blue, Manrope font, black menu item and navy risk panel stay CardioXplain's own.

## Components

| Need | Use |
|---|---|
| Main action | `<button>` or `.btn .btn-primary` (one per screen area) |
| Secondary action | `.btn .btn-light` |
| Small link in a card | link inside `.card-head`, or the shared rule in `base.css` |
| Destructive action | `.danger` in the user table |
| White card / dark risk card | `.card` / `.card .card-dark` |
| Number tile | `<StatTile>` |
| Icon or number in a circle | the shared rule in `base.css`; set `--round` to change the size |
| Risk chip | `.chip` + `categoryClass(category)` |
| Account status | `.chip .chip-active` |
| Field error | `<FieldError>` inside `.field`; the field edge turns red by itself. Give the field `aria-invalid` and `aria-describedby="name-error"` (see `LoginPage.jsx`) |
| Password box | `PasswordField` in `LoginPage.jsx` (show/hide button). Move it to `components/` if another page needs it |
| Message above the login form | `.login-status` with `.login-info`, `.login-success` or `.login-error`; one at a time |
| Wide table | wrap it in `.table-scroll` |
| Page title row | `<PageHeader>` |
| Loading | `<Skeleton>` |

## Page shell (desktop)

Every page after login is: sidebar, page header, content, footer. `Layout.jsx` draws the sidebar and footer, so pages never add their own.

- **Sidebar:** 248px, or 80px with icons only (user's choice, and always at 1101-1279px). The menu icons, avatar and Sign Out icon share one vertical line 40px from the left. That line is also the middle of the narrow sidebar, so nothing moves sideways when it narrows.
- **Rows:** menu links and Sign Out are 48px high with 14px side padding, a 20px icon and a 10px gap.
- **Hide/show arrow:** 28px, centred on the sidebar edge, with a 40px click area. It must stay clear of the logo mark in the narrow sidebar.
- **Name:** up to two lines, then cut. The full name is in the tooltip.
- **Short windows (620px high or less):** the menu scrolls inside the sidebar, so Sign Out is always reachable.
- **Content:** starts 32px from the sidebar and ends 32px from the window edge. Over 1920px wide it stays centred. There is one width for all pages. Add a narrower one only when a page needs it.
- **Page header:** always `<PageHeader>`: icon, title, one line of text, and a fact or the main action on the right. It is 104px high. Facts are plain text and end where the cards end.
- **Footer:** the line crosses the whole page and the text lines up with the content. On short pages it sits at the bottom of the window.
- **Scrolling:** the window is the only page scroller. Long tables, the chat and the short-window menu may scroll inside themselves. A new page opens at the top.

## Accessibility

- Text needs 4.5:1, large text and field edges 3:1. Checked on 2026-12-23: 174 kinds of text on all pages at 390px and 1440px. All pass except the disabled "Reset password" button (4.03:1), and WCAG does not require contrast for disabled buttons.
- Keyboard focus is a 3px blue ring. On `--night` or `--slate` use a white ring, because blue there is under 3:1.
- Aim for 44px touch targets. The smallest control is the 28px sidebar arrow, which has a 40px click area (WCAG 2.2 AA minimum is 24px).
- Never use colour alone: risk has a word, SHAP has + or − and hidden text, estimated values say "(estimated)".
- SHAP bars (2.6-2.95:1) and the light-background gauge (from 2.2:1) are under 3:1. This is accepted because the same value is always written beside them.
- Animations stop when the user asks for reduced motion.

## Deferred work

Not design-system work. Fix each one with its page.

| Page | Issue | Level |
|---|---|---|
| Dashboard, My History | The list of results does not say which ones used estimated values. `GET /history` needs to return `estimated_fields` | Medium |
| Dashboard, My History | Smokers' results saved before the smoking adjustment (CHANGES.md #29) keep their old scores, up to 4.8 points lower than today's calculation, so the trend mixes two versions | Medium |
| Simulator | There is no button to reset the boxes to the assessment's values | Low |
| Health Action Plan | Ticks are saved only in the browser, so they do not follow the user to another browser or device | Medium |
| Care Navigator | In live tests the AI often says the result is a "10 year" risk. The model has no time period. The instructions in `navigator_reply` need to say so | High |
| Care Navigator | The AI is not told which values were typical values, so it can guess wrongly about them. It is not given the score, so it says the user has no exact percentage | High |
| Care Navigator | An answer blocked by the safety filter shows the same message as a service failure ("currently unavailable") | Low |
| Backend | The prompt for the written explanation still tells the LLM that the model uses only Yes/No for lifestyle (`risk_narrative` in `llm_service.py`) | High |
| Backend | The written explanation can call a typical value healthy, for example "a healthy systolic blood pressure (120)" when the user chose "I don't know" | High |
| Backend | For a real website: `run.py` uses debug mode and there is no limit on failed logins | High |
| Result on phones | The "You" label can cover part of the total beside it | Medium |
| Login | No "Forgot password": only an administrator can reset a password. It needs backend work | Medium |
| Login | Registering with a used email says so, which lets someone check if an email has an account | Low |
| Login | No privacy page, although health inputs are sent to DeepSeek for the written advice | Medium |
| Tablet | Logo and Sign Out sit together in the middle of the top bar | Low |
| Dashboard and others | The Back button returns near the top, because the page is still loading when the browser restores the scroll position | Low |

## Clinical wording: what the code supports

| Question | Answer from the code |
|---|---|
| What is predicted? | Probability of the dataset's `cardio` label (CVD present), not future risk. No time period. |
| Is the probability calibrated? | Not measured. On the test set 24.5% of Low, 54.0% of Moderate and 83.2% of High had CVD, which is a rough check only. |
| Where do 40 and 70 come from? | Report Table 3.36. No clinical source is given in the project. |
| Unknown values? | Blood pressure 120/80, cholesterol and glucose Normal. Saved in `estimated_fields` and marked on screen. |
| SHAP units? | Probability (`model_output="probability"`), so baseline + effects = the score. The Framingham smoking effect is added to the Smoking row. |
| Baseline? | Average prediction for 100 training rows. |
| What-If? | Runs the same model again with changed inputs. It is not a prediction of what a real change would do. |
