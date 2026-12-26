import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const task = (type, text) => ({ type, task: text, steps: [`${text}: step one`, "Tick when done"] });
const day = (n, date) => ({ day: n, date, title: `Day ${n} focus`, blocks: {
  morning: [task("hydration", `Water day ${n}`), task("meal", `Breakfast day ${n}`)],
  afternoon: [task("workout", `Walk day ${n}`)],
  evening: [task("sleep", `Sleep day ${n}`)],
} });
const week = (number, start) => ({ week: number, theme: `Theme ${number}`, days: Array.from({ length: 7 }, (_, i) => {
  const n = (number - 1) * 7 + i + 1;
  return day(n, `2026-11-${String(start + i).padStart(2, "0")}`);
}) });
const plan = (length, weeks) => ({
  plan: { plan_text: "{}", generated_at: "2026-11-16T09:00:00", prediction_id: 7,
    calendar: { format: "calendar", length, start_date: "2026-11-16", weeks } },
  disclaimer: RESULT.disclaimer,
});
const NO_PLAN = [404, { error: "No health action plan yet." }];

beforeEach(() => {
  setToken("t1");
  localStorage.removeItem("cardioxplain_plan_7_2026-11-16T09:00:00");
});

test("plan shows a day-by-day calendar with dates, time blocks and checklists", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  expect(await screen.findByRole("heading", { name: "Week 1: Theme 1" })).toBeInTheDocument();
  const day1 = screen.getByRole("region", { name: "Mon 16 Nov 2026, Day 1: Day 1 focus" });
  expect(within(day1).getByRole("heading", { name: "Morning" })).toBeInTheDocument();
  expect(within(day1).getByRole("heading", { name: "Afternoon" })).toBeInTheDocument();
  expect(within(day1).getByRole("heading", { name: "Evening" })).toBeInTheDocument();
  expect(within(day1).getByRole("checkbox", { name: "Meal: Breakfast day 1" })).toBeInTheDocument();
  expect(within(day1).getByText("Breakfast day 1: step one")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Sun 22" }));
  expect(screen.getByRole("region", { name: "Sun 22 Nov 2026, Day 7: Day 7 focus" })).toBeInTheDocument();
  expect(screen.getByText(RESULT.disclaimer)).toBeInTheDocument();
});

test("ticked tasks are remembered after reload", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  const first = renderApp("/plan");
  await userEvent.click(await screen.findByRole("button", { name: "Tue 17" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Workout: Walk day 2" }));
  expect(screen.getByRole("checkbox", { name: "Workout: Walk day 2" })).toBeChecked();
  first.unmount();
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("button", { name: "Tue 17" }));
  expect(screen.getByRole("checkbox", { name: "Workout: Walk day 2" })).toBeChecked();
  await userEvent.click(screen.getByRole("button", { name: "Wed 18" }));
  expect(screen.getByRole("checkbox", { name: "Workout: Walk day 3" })).not.toBeChecked();
});

test("generate a 30-day plan, then the next week", async () => {
  const api = mockApi({
    "GET /auth/me": [200, { user: USER }], "GET /action-plan": NO_PLAN,
    "POST /action-plan": [201, plan(30, [week(1, 16)])],
    "POST /action-plan/next-week": [201, plan(30, [week(1, 16), week(2, 23)])],
  });
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("radio", { name: /30-day plan/ }));
  await userEvent.click(screen.getByRole("button", { name: "Generate my plan" }));
  expect(await screen.findByRole("heading", { name: "Week 1: Theme 1" })).toBeInTheDocument();
  expect(screen.getByText("30-day plan, 7 days ready")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Generate Week 2" }));
  expect(await screen.findByRole("heading", { name: "Week 2: Theme 2" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Mon 23" }));
  expect(screen.getByRole("region", { name: "Mon 23 Nov 2026, Day 8: Day 8 focus" })).toBeInTheDocument();
  const body = JSON.parse(api.mock.calls.find(([url, o]) => url === "/api/action-plan" && o.method === "POST")[1].body);
  expect(body).toEqual({ length: 30 });
});

test("today and finished days are marked, and day and week counts stay separate", async () => {
  const now = new Date();
  const iso = (add) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };
  const days = Array.from({ length: 7 }, (_, i) => day(i + 1, iso(i - 1))); // today is day 2
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [{ week: 1, theme: "T", days }])] });
  renderApp("/plan");
  expect(await screen.findByRole("button", { name: /, Today$/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getAllByText("7-day plan")[0]).toHaveClass("chip"); // the header; the other one is the length choice
  for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box);
  expect(screen.getByText("4 of 4 tasks done")).toBeInTheDocument();
  expect(screen.getByText("Whole week: 4 of 28 tasks done")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /, Today, All done$/ })).toBeInTheDocument();
  expect(screen.queryByText(/have passed/)).not.toBeInTheDocument();
});

test("steps with a safety reminder start open, others stay folded", async () => {
  const w = week(1, 16);
  w.days[0].blocks.afternoon[0].steps = ["Walk slowly", "Stop and rest if you feel dizzy"];
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [w])] });
  renderApp("/plan");
  expect((await screen.findByText("Walk slowly")).closest("details")).toHaveAttribute("open");
  expect(screen.getByText("Breakfast day 1: step one").closest("details")).not.toHaveAttribute("open");
});

test("a warning is always in view, on the plan and on the dashboard, and the steps stay folded", async () => {
  const w = week(1, new Date().getDate());
  Object.assign(w.days[0], { date: new Date().toLocaleDateString("en-CA") });
  Object.assign(w.days[0].blocks.morning[0], { caution: "Keep it easy.", steps: ["Ambil 1 ketul dada ayam"] }); // chicken breast is not chest pain
  delete w.days[0].blocks.evening[0].steps;
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [w])],
    "GET /history": [200, { predictions: [{ prediction_id: 9, prediction_date: "2026-11-10T09:00:00", risk_score: 0.4, risk_percent: 40, risk_category: "Moderate" }] }] });
  const { unmount } = renderApp("/plan");
  const warning = await screen.findByText("Keep it easy.");
  expect(warning.closest("details")).toBeNull();
  expect(screen.getByText("Ambil 1 ketul dada ayam").closest("details")).not.toHaveAttribute("open");
  expect(screen.getAllByRole("checkbox")[0]).toHaveAccessibleDescription("Keep it easy.");
  unmount();
  renderApp("/dashboard");
  expect(await screen.findByText("Keep it easy.")).toBeInTheDocument();
});

test("the user is told when ticks cannot be saved", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  const box = await screen.findByRole("checkbox", { name: "Workout: Walk day 1" });
  const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  await userEvent.click(box);
  blocked.mockRestore();
  expect(screen.getByText(/ticks will be lost/)).toBeInTheDocument();
});

test("a plan that fails to load cannot be overwritten by mistake", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [500, { error: "Something went wrong." }] });
  renderApp("/plan");
  expect(await screen.findByText(/Something went wrong\. Reload the page to try again\./)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Generate/ })).not.toBeInTheDocument();
});

test("7-day plan has no next-week button", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  await screen.findByRole("heading", { name: "Week 1: Theme 1" });
  expect(screen.queryByRole("button", { name: /Generate Week/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByText("Make a new plan"));
  expect(screen.getByRole("button", { name: "Generate a new plan" })).toBeInTheDocument();
});

test("generate button disabled while waiting", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": NO_PLAN });
  const real = api.getMockImplementation();
  api.mockImplementation((url, o) => (o.method === "POST" ? new Promise(() => {}) : real(url, o)));
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("button", { name: "Generate my plan" }));
  const button = screen.getByRole("button", { name: /Generating your plan... \(this can take up to 45 seconds\)/ });
  expect(button).toBeDisabled();
  await userEvent.click(button);
  expect(api.mock.calls.filter(([, o]) => o.method === "POST")).toHaveLength(1);
});

test("plan never sends What-If values, also not those an older page left in the browser", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": NO_PLAN,
    "POST /action-plan": [201, plan(7, [week(1, 16)])] });
  renderApp({ pathname: "/plan", state: { lifestyle: { active: 1 }, focus: ["smoking", "alcohol"], user_id: 1 } });
  await userEvent.click(await screen.findByRole("button", { name: "Generate my plan" }));
  await screen.findByRole("heading", { name: "Week 1: Theme 1" });
  const body = JSON.parse(api.mock.calls.find(([, o]) => o.method === "POST")[1].body);
  expect(body).toEqual({ length: 7 });
});

test("a plan that was made from What-If values says so", async () => {
  const old = plan(7, [week(1, 16)]);
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, { ...old, plan: { ...old.plan, from_simulation: true } }] });
  const { unmount } = renderApp("/plan");
  expect(await screen.findByText(/was made from values you tried in the What-If Simulator/)).toBeInTheDocument();
  unmount();
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, old] });
  renderApp("/plan");
  await screen.findByRole("heading", { name: "Week 1: Theme 1" });
  expect(screen.queryByText(/was made from values you tried/)).not.toBeInTheDocument();
});

test("plan unavailable shows message and risk category", async () => {
  mockApi({
    "GET /auth/me": [200, { user: USER }], "GET /action-plan": NO_PLAN,
    "POST /action-plan": [503, { error: "Health Action Plan is currently unavailable. Please try again later.",
      risk_score: 0.41, risk_category: "Moderate" }],
  });
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("button", { name: "Generate my plan" }));
  expect(await screen.findByText("Health Action Plan is currently unavailable. Please try again later.")).toBeInTheDocument();
  expect(screen.getByText("Your risk category: Moderate")).toBeInTheDocument();
});

test("plan page without assessment links to the form", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }],
    "GET /action-plan": [404, { error: "Please complete a Risk Assessment first." }] });
  renderApp("/plan");
  expect(await screen.findByText("Please complete a Risk Assessment first.")).toBeInTheDocument();
  expect(within(screen.getByRole("main")).getByRole("link", { name: "New Assessment" })).toHaveAttribute("href", "/assessment");
  expect(screen.queryByRole("button", { name: "Generate my plan" })).not.toBeInTheDocument();
});

test("old text plan still shows", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, {
    plan: { plan_text: "## Week 1\n- Walk 20 minutes a day", calendar: null,
      generated_at: "2026-06-12T09:00:00", prediction_id: 7 }, disclaimer: RESULT.disclaimer }] });
  renderApp("/plan");
  expect(await screen.findByRole("heading", { name: "Week 1" })).toBeInTheDocument();
  expect(within(screen.getByRole("article")).getByRole("listitem")).toHaveTextContent("Walk 20 minutes a day");
});

test("a newly generated plan starts with nothing ticked", async () => {
  const newer = plan(7, [week(1, 16)]);
  newer.plan.generated_at = "2026-11-17T10:00:00";
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])],
    "POST /action-plan": [201, newer] });
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("checkbox", { name: "Workout: Walk day 1" }));
  await userEvent.click(screen.getByText("Make a new plan"));
  await userEvent.click(screen.getByRole("button", { name: "Generate a new plan" }));
  await screen.findByText(/Generated: 17 Nov 2026/);
  expect(screen.getByRole("checkbox", { name: "Workout: Walk day 1" })).not.toBeChecked();
  localStorage.removeItem("cardioxplain_plan_7_2026-11-17T10:00:00");
});

test("only the chosen day is shown and the day buttons switch it", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  expect(await screen.findByRole("region", { name: "Mon 16 Nov 2026, Day 1: Day 1 focus" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: /Day 2:/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Mon 16" })).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(screen.getByRole("button", { name: "Tue 17" }));
  expect(screen.getByRole("region", { name: "Tue 17 Nov 2026, Day 2: Day 2 focus" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: /Day 1:/ })).not.toBeInTheDocument();
});

test("an existing plan comes first; making a new one is a folded option below it", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  const weekHeading = await screen.findByRole("heading", { name: "Week 1: Theme 1" });
  const newPlan = screen.getByText("Make a new plan").closest("details");
  expect(newPlan).not.toHaveAttribute("open");
  expect(weekHeading.compareDocumentPosition(newPlan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("desktop: rings, counts and cheer follow the ticks, and ticks are still saved", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])] });
  renderApp("/plan");
  expect(await screen.findByText("Start with one small task.")).toBeInTheDocument();
  expect(screen.getByText("0 of 2 done")).toBeInTheDocument(); // morning
  for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box);
  expect(screen.getByText("4 of 4 tasks done")).toBeInTheDocument();
  expect(screen.getByText("Everything is done. Well done!")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Mon 16, All done" })).toHaveAttribute("aria-pressed", "true");
  expect(await screen.findByText("14")).toBeInTheDocument(); // 4 of 28 = 14.3, in the ring
  expect(JSON.parse(localStorage.getItem("cardioxplain_plan_7_2026-11-16T09:00:00"))).toHaveLength(4);
  await userEvent.click(screen.getByRole("button", { name: "Tue 17" }));
  expect(screen.getByRole("region", { name: "Tue 17 Nov 2026, Day 2: Day 2 focus" })).toBeInTheDocument();
  await userEvent.click(screen.getAllByRole("checkbox")[0]);
  expect(await screen.findByText("18")).toBeInTheDocument(); // 5 of 28 = 17.9: normal rounding
  vi.unstubAllGlobals();
});

test("desktop: the segmented control picks the length and the replace warning stays", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(7, [week(1, 16)])],
    "POST /action-plan": [201, plan(30, [week(1, 16)])] });
  renderApp("/plan");
  await userEvent.click(await screen.findByText("Make a new plan"));
  expect(screen.getByText("A new plan replaces this one for good: it is not kept in Plan History, and your ticks do not carry over.")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "7-day plan" })).toBeChecked();
  await userEvent.click(screen.getByRole("radio", { name: "30-day plan" }));
  expect(api.mock.calls.some(([, o]) => o.method === "POST")).toBe(false); // choosing a length does not replace anything
  await userEvent.click(screen.getByRole("button", { name: "Generate a new plan" }));
  expect(await screen.findByText("30-day plan, 7 days ready")).toBeInTheDocument();
  const body = JSON.parse(api.mock.calls.find(([, o]) => o.method === "POST")[1].body);
  expect(body).toEqual({ length: 30 });
  vi.unstubAllGlobals();
});

describe("desktop generation", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} })));
  afterEach(() => vi.unstubAllGlobals());
  const posts = (api) => api.mock.calls.filter(([, o]) => o.method === "POST");

  test("the button shows the week, and nothing else can start meanwhile", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, [week(1, 16)])] });
    const real = api.getMockImplementation();
    let finish; // the test decides when the server answers
    api.mockImplementation((url, o) => (o.method === "POST" ? new Promise((done) => { finish = done; }) : real(url, o)));
    renderApp("/plan");
    await userEvent.click(await screen.findByRole("button", { name: "Generate Week 2" }));
    expect(screen.getByText("This can take up to 45 seconds")).toBeInTheDocument();
    const working = screen.getByRole("button", { name: /^Generating Week 2 of 5/ });
    expect(working).toHaveAttribute("aria-disabled", "true");
    expect(working).toHaveFocus();
    await userEvent.click(working);
    await userEvent.click(screen.getByText("Make a new plan"));
    expect(screen.getByRole("button", { name: "Generate a new plan" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "30-day plan" })).toBeDisabled();
    expect(posts(api)).toHaveLength(1);
    finish(new Response(JSON.stringify(plan(30, [week(1, 16), week(2, 23)])), { status: 201 }));
    expect(await screen.findByRole("heading", { name: "Week 2: Theme 2" })).toBeInTheDocument();
    expect(screen.getByText("Week 2 of 5 is ready.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Week 1: Theme 1" })).toHaveAttribute("aria-expanded", "true"); // the week being read stays open
    expect(screen.getByRole("button", { name: "Week 2: Theme 2" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Generate Week 3" })).toBeEnabled();
  });

  test("a failed week can be tried again and the current plan stays", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, [week(1, 16)])],
      "POST /action-plan/next-week": [503, { error: "Health Action Plan is currently unavailable. Please try again later.", risk_category: "High" }] });
    renderApp("/plan");
    await userEvent.click(await screen.findByRole("button", { name: "Generate Week 2" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Week 2 of 5 was not generated.");
    expect(alert).toHaveTextContent("Your current plan has not changed.");
    expect(screen.getByRole("heading", { name: "Week 1: Theme 1" })).toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: "Try Again" }));
    await screen.findByRole("alert");
    expect(posts(api).map(([url]) => url)).toEqual(["/api/action-plan/next-week", "/api/action-plan/next-week"]);
  });

  test("a plan changed in another tab asks for a reload, not a retry", async () => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, [week(1, 16)])],
      "POST /action-plan/next-week": [409, { error: "Your plan was changed in another tab. Please reload the page." }] });
    renderApp("/plan");
    await userEvent.click(await screen.findByRole("button", { name: "Generate Week 2" }));
    expect(await screen.findByRole("button", { name: "Reload Page" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try Again" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("has not changed");
  });

  test("when the connection drops, it does not claim the week was lost", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, [week(1, 16)])] });
    const real = api.getMockImplementation();
    api.mockImplementation((url, o) => (o.method === "POST" ? Promise.reject(new TypeError("Failed to fetch")) : real(url, o)));
    renderApp("/plan");
    await userEvent.click(await screen.findByRole("button", { name: "Generate Week 2" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("No answer for Week 2 of 5.");
    expect(alert).toHaveTextContent("It may still have been saved.");
    expect(within(alert).getByRole("button", { name: "Reload Page" })).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: "Try Again" })).toBeInTheDocument();
  });

  test("each week folds on its own; ticks and the chosen day are kept", async () => {
    // The mock plan is in the past, so the last week that started counts as the current one.
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, [week(1, 16), week(2, 23)])] });
    renderApp("/plan");
    const first = await screen.findByRole("button", { name: "Week 1: Theme 1" });
    const second = screen.getByRole("button", { name: "Week 2: Theme 2" });
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("16 Nov to 22 Nov 2026")).toBeInTheDocument();
    await userEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(second).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "Wed 18" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Workout: Walk day 3" }));
    expect(screen.getByRole("button", { name: "Mon 23" })).toHaveAttribute("aria-pressed", "true"); // week 2 keeps its own day
    await userEvent.click(first);
    await userEvent.click(first);
    expect(screen.getByRole("button", { name: "Wed 18" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("checkbox", { name: "Workout: Walk day 3" })).toBeChecked();
    expect(screen.getByText("Whole week: 1 of 28 tasks done")).toBeInTheDocument();
  });

  test("the next week waits in a placeholder with its number and dates", async () => {
    const weeks = [1, 2, 3, 4].map((n) => week(n, 16));
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, plan(30, weeks.slice(0, 1))],
      "POST /action-plan/next-week": [201, plan(30, weeks)] });
    renderApp("/plan");
    const next = await screen.findByRole("region", { name: "Week 2, not generated yet" });
    expect(within(next).getByText("23 Nov to 29 Nov 2026")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Wed 18" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Workout: Walk day 3" }));
    await userEvent.click(within(next).getByRole("button", { name: "Generate Week 2" }));
    // Four weeks are ready now, so the last placeholder holds the 2 days that are left.
    const last = await screen.findByRole("region", { name: "Week 5, not generated yet" });
    expect(within(last).getByText("23 Nov to 24 Nov 2026")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Week 2, not generated yet" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Workout: Walk day 3" })).toBeChecked(); // the tick and the chosen day are kept
    expect(screen.getByRole("heading", { name: "Week 4: Theme 4" })).toHaveFocus();
  });
});

describe("a new assessment is suggested only after the last day", () => {
  const from = (offset, length) => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() + offset + i);
      return day(i + 1, date.toLocaleDateString("en-CA"));
    });
    return plan(length, [{ week: 1, theme: "Theme 1", days }]);
  };

  test.each([["day 1", 0, 7], ["the last day", -6, 7], ["between two weeks", -8, 30]])("not on %s", async (_, offset, length) => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, from(offset, length)] });
    renderApp("/plan");
    await screen.findByRole("heading", { name: "Week 1: Theme 1" });
    const main = within(screen.getByRole("main"));
    expect(main.queryByRole("link", { name: "New Assessment" })).not.toBeInTheDocument();
    expect(main.queryAllByText(/^Week 1 is over\. Generate the next week/)).toHaveLength(length === 30 ? 1 : 0);
    expect(screen.getByRole("link", { name: "New Assessment" })).toHaveAttribute("href", "/assessment"); // still in the menu
  });

  test("the day after it, above the plan, which stays readable and tickable", async () => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, from(-7, 7)] });
    renderApp("/plan");
    const next = await screen.findByRole("region", { name: "Your plan has ended" });
    expect(within(next).getByRole("link", { name: "New Assessment" })).toHaveAttribute("href", "/assessment");
    expect(within(next).getByText(/this plan stays in Plan History/)).toBeInTheDocument();
    const box = screen.getAllByRole("checkbox", { name: /^Hydration/ })[0];
    await userEvent.click(box);
    expect(box).toBeChecked();
  });
});
