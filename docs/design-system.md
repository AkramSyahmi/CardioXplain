# CardioXplain design system

**Make CardioXplain look like a more polished version of itself, not a different product.**
Change something only when it clearly helps usability, accessibility, hierarchy, consistency, readability or maintenance.

Every shared value lives in `frontend/src/styles/tokens.css`. This page explains when to use which.

**On desktop, the dashboard is the model for every page after login.** See "Desktop look" below. Sizes and greys listed elsewhere on this page are the base values, used by phones, tablets and the login page.

## What must stay

- Logo, blue `#2155f5`, Manrope font. The cyan exists only inside the logo image.
- Pill buttons, black active menu item, rounded fields and cards.
- Dark slate risk cards, tick gauge, SHAP bars (orange raises, green lowers), pastel quick actions.
- Equal-height cards side by side (except the desktop dashboard, see "Dashboard" below), 3D heart on the desktop login page.
- **Quick-login box** (`.quick-login`, dev only): do not change it. It has its own fixed sizes and reads `--panel`, `--ink`, `--ink-2`, `--line`, `--blue-soft` and `--r-md`, so changing one of those values changes the box too.

## Where styles live

| File | Holds |
|---|---|
| `styles/tokens.css` | all shared values. The desktop look is the last block |
| `styles/base.css` | plain HTML elements, `.card`, `.btn`, `.chip`, tables, icon circles |
| `styles/forms.css` | fields, errors, Yes/No pills |
| `components/*.css`, `pages/*.css` | one component or page |
| `styles/desktop-spacing.css` | desktop overrides, loaded last. Section 9 is the shared desktop look, section 10 is only the dashboard's layout |

## Colours

| Group | Tokens |
|---|---|
| Surfaces | `--ground #f5f7fa` page, `--tile #fff` card, `--panel #f5f6f8` quiet area, `--night #0f1216`, `--slate #0f172a to #1e293b` |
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
| Page title (`h1`) | 2.2-3.6rem, 800 (desktop 3rem) |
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
- Radius: `--r-xl` 32 cards, `--r-lg` 24 tiles, `--r-md` 18 fields and notices, `--r-sm` 10, `--r-xs` 8, `--pill`.
- Depth: on desktop, white cards have one soft shadow and no edge. Phones use `--hairline`, `--card-shadow` and `--shadow`. Do not put a card inside another card.
- Breakpoints: 420, 560, 720, 820 (login), 1024 (login), 1100 (tab bar becomes sidebar), 1280 (full sidebar), 1366, 1440, 1600.

## Desktop look (every page after login)

Styled after apple.com. The values were measured on apple.com/store on 2026-12-23. They apply from 1101px, inside the page content only, so the login page and its quick-login box do not change. The sidebar sets the same greys itself (`.topbar` in `Layout.css`).

| Part | Value | Token |
|---|---|---|
| Page | `#f5f5f7` | `--ground` |
| Cards | white, no edge, 28px corners, 20px apart | `--tile`, `--r-xl`, `--card-gap` |
| Tiles, fields | 20px and 14px corners | `--r-lg`, `--r-md` |
| Padding in a card | 24px, 32px from 1440px | `--card-pad` |
| Shadow | `2px 4px 12px` black at 8%; `2px 4px 16px` at 16% on hover | `--card-shadow`, `--card-shadow-hover` |
| Text | `#1d1d1f`; quieter text `#515154`, darker than Apple's `#6e6e73` so small text is easy to read | `--ink`, `--ink-2` |
| Quiet areas and buttons | `#f5f5f7`; `#e8e8ed` on hover | `--panel`, `--panel-hover` |
| Dividers | 1px `#e8e8ed` | `--line` |
| Page title | 3rem, with one line of 1.3rem text under it and no icon | |
| Card title (`h2`) | 1.4rem, 1.5rem from 1440px ("In plain words" is always 27px, in `--blue`) | `--h2` |
| Small text | 0.9rem to 1rem | `--text-xs` to `--text-label` |
| Hover and press | 0.3s; a press shrinks to 0.98. Off when the user asks for less motion | `--glide` |
| Width | content stops at 1680px and is centred, with at least 24px on each side | `--content`, `--page-pad` |

- **Buttons:** blue pill for the main action. In a white card, `.btn-light` and small links are a grey pill without an outline. On the grey page `.btn-light` is white.
- **Tables in a card:** thin dividers. The first and last columns line up with the card title.
- **Links that are whole cards** grow to 1.01 on hover. Other cards do not move.
- **Fields** keep the darker `--field-line` edge, because it must reach 3:1.
- For a new page, use `<PageHeader>`, `.card`, `.btn`, `.chip`, `.field` and plain tables. They already have this look. Do not write these values again in a page's own CSS.

Not copied from Apple: the logo, brand blue, Manrope font, black menu item and navy risk panel stay CardioXplain's own.

### Dashboard layout

What shows depends on the number of results:

| Results | Below the navy panel |
|---|---|
| 0 | No panel: three steps, *Start My First Assessment* (blue) and *Take a Quick Tour* (`btn-light`) |
| 1 | *Your starting point* (`.early`, 5/12) beside Today's plan (7/12) |
| 2 | *First and latest* (`.early`) beside Today's plan. No chart, totals or table, and no "above previous" in the panel, because the card says it |
| 3 or more | The full layout below |

- One blue button on the page: the one in Today's plan (Create, Continue or New Assessment). New Assessment in the header is white.
- Today's plan does not depend on the number of results. Its states come from `planStatus`.

Order with three or more results: the score and why (navy panel), the trend beside today's plan, recent results, quick actions. When there is no plan for today, the trend takes the whole row and the plan becomes one line under it.

- The plan is at least as tall as the trend card and grows with its tasks. Opening it never resizes the trend card.
- 20px between cards, 48px before the quick actions and before the footer.

### New Assessment form

`pages/AssessmentPage.css`, everything under `.assessment-form`. The What-If form does not use it yet.

- Fields are 52px high. The unit in a label is lighter than its name. Focus is a 2px blue edge with a soft ring around it.
- After a rejected form, the page goes to the first wrong field. A message goes away once its field is edited. The API still decides what is valid.
- The BMI row shows the number only. It does not judge it.
- `.plan-warning`: an amber note above the form when a new result would hide an unfinished plan. It comes before the form, so nobody loses answers by going back.

### Risk chart (`RiskTrend`)

- Desktop: faint risk bands, light dashed gridlines, dashed lines at 40% and 70%, and a legend with the three ranges. Phones and tablets name the bands beside the chart and use straight lines.
- The whole history always fits the card. Dates are shown where they fit. When dots would run together, only the key ones are drawn, and pointing at the chart still shows a result.
- The desktop line is a monotone curve (`smoothPath`). It passes through every result and stays between the two it joins. Do not replace it with an ordinary spline: that one swings above and below the real results. Only real results get a dot.
- `tall` gives more height for a chart as wide as the page.

### My History

- Order: four `StatTile`s, `<RiskTrend tall>` across the page, then the table. Phones and tablets show the table only.
- The average is rounded down, like every other risk percent (`averagePercent` in `format.js`).

### Privacy Notice

- `pages/PrivacyPage.css`. The only page with a centred title and an icon above it: it is for reading, not for working.
- 840px wide. The sections share one card with dividers. The agreement is a separate card.

### Assessment Result

- Desktop order: score beside "In plain words", four number tiles, main factors with the SHAP chart folded under them, next step, three smaller action cards. `ResultView` builds the page in that order, so the Tab key follows the screen. Phones keep their own order.
- Desktop styles are under `.result-wide` in `ResultView.css`. The simulator (`.sim-wide`) shares the chart styles.
- `<FactorExplanation>` is the same on the result page and in the simulator: main factors as bars, then one `<details>` with the full chart. Both sides use one scale (`barScale`), and the direction is always in words and signs, not only in colour.
- `<RiskGauge detailed>` marks 40 and 70 outside the arc and shows the score as a white bar. One CSS number, `--sweep`, moves the bar and lights the segments together.
- `groupNarrative` in `format.js` groups the saved explanation by sentence and keeps every word. A short text, or one with its own headings or lists, is shown as it is.
- `<ActionCards>` inside a `.dash-actions` section gives the same large links as the dashboard.
- An estimated tile stays white. Its icon and the words "Estimated value" are amber. SHAP rows and the exact table use the same amber (`.est`), and "In plain words" lists the values that were not measured.

### What-If Simulator

- `<SliderField>` joins a slider and a number box. `max` is the API's limit. `easy` is where the slider ends for everyday values; typing a higher number makes the slider grow to `max`.
- The black mark is the assessment's value. Light blue is the difference between it and the new value.
- The slider glides when a value is typed or reset. While it is dragged the handle follows the pointer exactly, and it settles on its step when let go.
- Numbers count for 0.2s. The form holds the real value from the start, so a number in between is never sent.
- The page never works out a risk itself. The gauge moves between two scores the API returned.
- Both gauges use `places={1}` and the API's `shown_percent`. The large difference is the API's `change_percent_points`, which is the difference of those two shown numbers.
- `.sim-steps`: three short steps as plain text above the form, with small blue numbers. No card. It counts on the same `gauge-sweep` as the gauge, so both arrive together.
- The what-if category shows only when its number is almost there. With reduced motion everything is shown at once and the page jumps to the result.
- Phones keep the plain number boxes.

### Health Action Plan

- Desktop styles are under `.plan` in `PlanCalendar.css`, so the dashboard's Today's plan, which shares some classes, stays as it is. Only the tick is shared.
- Rings and bars are green (`--success`). Blue means the open day or today. A finished day also gets a tick and the words "All done".
- The week's percentage uses normal rounding (risk percentages are still rounded down). The plan length is two radio buttons drawn as a segmented control (`.segments`).
- The tick (`.round-tick`) is a real checkbox drawn as a circle: 28px here, 24px in Today's plan on the dashboard (`--tick-size`). With forced colours the browser's own checkbox comes back.
- "How to do it" is a native `<details>`, closed at first. A warning (`.task-caution`, amber with an icon; `.today-caution` on the dashboard) stands outside it, always in view, and the tick is linked to it with `aria-describedby`. In older plans without a separate warning, steps with a safety word start open.
- Every week folds on its own (`.week-fold`). At first only the current week is open: the last one that has started, or week 1. A newly generated week arrives folded, unless today is in it. A folded week stays in the page but is hidden from the keyboard and screen readers. Each week keeps its own open day.
- While a week is generated, its button is the status: light blue, a turning ring, "Generating Week 2 of 5". It uses `aria-disabled`, so it keeps the keyboard focus. There is no percentage, because the real progress is not known.
- The next week of a 30-day plan is a placeholder (`NextWeek`, `.week-next`) with the same layout as a real week: dashed edge, dashed ring, no shadow. While it is made, the card's ring turns instead of a ring in the button.
- New Assessment is suggested in one place only, above the plan, and only after its last day.
- A failure is shown beside the button that started it. "Try Again" is only offered when it can help. "Reload Page" is for a plan changed in another tab, or when no answer came back.
- Phones keep the plain day buttons and grey task boxes.

### Login

- From 1101px; smaller screens keep the older layout. The dark panel is sticky and one window high, so the heart does not move when the form gets longer.
- The heart takes the height left between the tagline and the headline. Do not give it a fixed size.
- Sign in / Create account uses the browser's View Transitions (`glide` in `LoginPage.jsx`, names in `LoginPage.css`). A new part of the form needs its own `view-transition-name`. Browsers without it, and reduced motion, switch at once.
- New values are set on the form parts, never on `.login` itself, because the quick-login box reads the shared ones.

### Care Navigator

- Desktop has its own layout in `NavigatorPage.jsx`; the messages, form and safety texts are shared with phones.
- The page scrolls, not a box. `.nav-dock` (emergency line, question box, disclaimer) is sticky at the bottom.
- Answers are open text on the page, at most 740px wide. They start where the text in the question box starts, and blue bubbles end where the send button ends. Only the user's own messages (blue) and errors (red) have a bubble.
- The question box grows with the text, then scrolls inside. The page moves by the same amount, so the last answer is never covered.
- A new answer scrolls into view, but a long one stops with its question at the top. Someone who scrolled away is left there.
- Suggested questions are cards at the start, then small pills under the latest answer only (not while waiting, not under an error). A question already asked is left out.
- After the first question, the title and "New Conversation" stay at the top. The button clears the chat at once, and a late answer to the old chat is dropped.
- "Privacy and limits" is a native popover. It opens above the emergency line and never covers it.
- The dots mean "working". The words "Preparing an answer..." are always beside them.

### Model Performance (admin)

- Order: model evaluation, system usage, recent activity. AUC leads on the dark card; accuracy, precision, recall and F1-score are `StatTile`s beside it, each with one plain line that says what it measures.
- Every bar, ring and shade is sized by a number from the API. Nothing on the page is a fixed example value.
- The AUC bar runs from 0.5 (guessing) to 1.0 (perfect), so it is shorter than the number may suggest.
- Confusion matrix: still a real table. Each percentage is a share of its row, and it also sets how blue the cell is. Blue is used because these are counts, not risk levels.
- Risk colours appear only in the category check and the ring, where they mean Low, Moderate and High. The number is always written beside the colour.
- LLM success is rounded down to one decimal, so one failure never reads as 100%. The bar has a green part and a muted red part, sized by the two counts.
- Motion: every chart plays its opening once, when it scrolls into view (`useChartsInView`). Pointing at a part of the ring or the LLM bar, or at its name, quiets the other parts. The numbers are always visible, so nothing depends on hover.
- Hyperparameters are a native `<details>`. Recent activity shows five rows a page with two round buttons; an empty cell has a dash. The API sends the newest 50 rows and no overall total, so a full list says "of the latest 50".
- Phones and tablets keep the plain tiles and tables.

### User Management (admin)

- Desktop rows are in `pages/AccountRow.jsx`: avatar with initials, name and email, status, date and a three-dot menu. The group title already gives the role, so there is no role column. Phones and tablets keep the controls in the row.
- The menu is a native popover: Escape, a click elsewhere or scrolling closes it. The arrow keys move through it. It opens upwards near the bottom of the window. The button gets a grey circle on hover, a darker one while pressed (0.15-0.18s); the menu takes 0.2s and moves out of its button.
- Two rules, checked on the page and again by the server: nobody deactivates their own account, and one active administrator always stays. A blocked choice is grey and says why.
- Changing a role, setting a password and deactivating open a dialog that shows the full name and email. Deactivate starts on Cancel. Reactivating needs no question, because it can be undone.
- Changes to your own account say what will happen: a new password signs you out, and giving up the role closes the administrator pages.
- A long name or email ends in dots; the tooltip and the dialogs show all of it.
- The result of a change shows at the bottom of the window for 6 seconds.
- `<GuidedTour>`: a white card (348px) beside the menu item it explains, on a 50% dark shade. The shade is the shadow of the bright spot, so both move as one (280ms, no bounce; none with reduced motion). *Next* is blue, *Back* is `btn-light`, *Skip Tour* is plain text. Arrow keys move, Escape closes, a click on the shade does nothing. If the menu item cannot be seen, the card stands in the middle.
- `<Modal>` (`Modal.css`) is the shared dialog, also used by New Assessment before an unfinished plan becomes read-only and by Quick Tour before it leaves a page with input. The main button names what it does (*Submit Assessment*). The dialog keeps the keyboard focus inside and gives it back when it closes.

## Messages and empty pages

- After a result, a simulation and a finished plan, `NextStep` gives one thing to do, with the only blue button in that area. A new user gets `FirstSteps` on the dashboard instead of empty cards.
- Something failed: `<p role="alert" className="form-error">` with the `alert` icon. Never offer New Assessment for a server error; only a 404 means there is no assessment.
- Nothing to show yet: `<div className="empty">` with one sentence and one button. On desktop it is a white card.
- `PageHeader` also sets the browser tab title.

## Motion (desktop)

Everything is in `styles/motion.css`. Use a token and a shared animation before writing a new one. Phones keep their own short transitions.

| Token | Value | Use it for |
|---|---|---|
| `--quick` | 0.2s | Things that follow the pointer: chart tip, pop-up help |
| `--glide` | 0.3s | A change of state: hover, colour, focus, a fade |
| `--move` | 0.4s | A change of place or size: a thumb, a fold, an arrow, the sidebar |
| `--arrive` | 0.7s | Something new: a card, a bar, a ring that fills |
| `--settle`, `--travel` | curves | `--settle` stops softly; `--travel` is for the gauge and the chart line |

- Shared animations: `fade-in`, `rise-in` (distance in `--rise`), `grow-in` (bars), `spin`.
- A new page, and each part whose data arrives later, fades in. The sidebar stays still.
- A press answers in 0.1s and eases back in 0.3s.
- While loading, the skeleton keeps the footer below the window, so nothing jumps.
- JavaScript that moves something asks `calm()` or `scrollBehavior()` in `motion.js` first. CSS is switched off by `base.css` when the user asks for less motion.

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

- **Sidebar account area:** account, Quick Tour (general users), language, Sign Out. All are 44px rows with a line icon. On phones Quick Tour is an icon button in the top bar.
- **Sidebar:** 248px, or 80px with icons only (user's choice, and always at 1101-1279px). The menu icons, avatar and Sign Out icon share one vertical line 40px from the left. That line is also the middle of the narrow sidebar, so nothing moves sideways when it narrows.
- **Logo:** centred in the sidebar at both widths. It grows to 105% on hover (0.2s), except with reduced motion.
- **Surface:** off-white `#fbfbfd`, between the grey page and the white cards. Hover uses `--quiet`, a see-through grey.
- **Groups:** Overview (Dashboard, New Assessment, My History) and Health Tools (What-If Simulator, Health Action Plan, Care Navigator). Admins have one group, Administration. With icons only, a short line replaces the second group's name.
- **Rows:** menu links and Sign Out are 44px high, with a 20px icon and a 12px gap. Text is weight 500; the current page is 600 on the black pill.
- **Group names:** 13px, `#6e6e73` (4.9:1). These and the footer are the only text under 13.5px.
- **Profile:** avatar, name, role and Sign Out sit under a thin divider. The account part gets the `--quiet` grey on hover (0.2s); it is not a button, so the pointer stays an arrow. The avatar is pale blue with dark blue initials.
- **Language menu:** a row above Sign Out with a globe, the current language and a small up/down arrow. It opens a small white menu with a tick beside the current language. In the narrow sidebar only the globe shows. The login page has the same menu at the top right of the form side. Desktop only.
- **Two languages:** write page text as `t("English text")` and add the Malay to `frontend/src/locales/ms.js`; a test fails when one is missing. Malay is often longer, so check the sidebar (about 170px for a label), buttons and tables in both languages. The tagline and the university name are not translated.
- **Hide/show arrow:** 24px (the arrow leans the way the edge will move on hover), centred on the sidebar edge, with a 40px click area. It must stay clear of the logo mark in the narrow sidebar.
- **Name:** up to two lines, then cut. The full name is in the tooltip.
- **Short windows (620px high or less):** the menu scrolls inside the sidebar, so Sign Out is always reachable.
- **Content:** starts 24px from the sidebar and ends 24px from the window edge, up to 1680px wide, then it stays centred. There is one width for all pages. Add a narrower one only when a page needs it.
- **Page header:** always `<PageHeader>`: title, one line of text (phones also show the icon), and a fact or the main action on the right. It is 104px high. Facts are plain text and end where the cards end.
- **Footer:** 12px in `#6e6e73`, left-aligned in a column of up to 980px, centred in the area beside the sidebar and 80px below the content. Attribution and medical disclaimer, a thin line, then name and year, tagline and country. No links, because the sidebar has them. On short pages it sits at the bottom of the window.
- **Scrolling:** the window is the only page scroller. Long tables, the chat and the short-window menu may scroll inside themselves. A new page opens at the top.

## Accessibility

- Text needs 4.5:1, large text and field edges 3:1. Checked on 2026-12-23: 174 kinds of text on all pages at 390px and 1440px. All pass except the disabled "Reset password" button (4.03:1), and WCAG does not require contrast for disabled buttons.
- Keyboard focus is a 3px blue ring. On `--night` or `--slate` use a white ring, because blue there is under 3:1.
- Aim for 44px touch targets. The smallest control is the 24px sidebar arrow, which has a 40px click area (WCAG 2.2 AA minimum is 24px).
- Never use colour alone: risk has a word, SHAP has + or − and hidden text, estimated values say "(estimated)".
- SHAP bars (2.6-2.95:1) and the light-background gauge (from 2.2:1) are under 3:1. This is accepted because the same value is always written beside them.
- Animations stop when the user asks for reduced motion.

## Deferred work

Not design-system work. Fix each one with its page.

| Page | Issue | Level |
|---|---|---|
| Dashboard, My History | The list of results does not say which ones used estimated values. `GET /history` needs to return `estimated_fields` | Medium |
| Dashboard, My History | Smokers' results saved before the smoking adjustment (CHANGES.md #29) keep their old scores, up to 4.8 points lower than today's calculation, so the trend mixes two versions | Medium |
| Simulator | On phones there is no button to reset the boxes to the assessment's values | Low |
| Health Action Plan | Ticks are saved only in the browser, so they do not follow the user to another browser or device | Medium |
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
