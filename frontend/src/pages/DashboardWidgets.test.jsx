import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const HISTORY = {
  predictions: [
    { prediction_id: 9, prediction_date: "2026-06-12T08:48:00", risk_score: 0.66, risk_percent: 66, risk_category: "Moderate" },
    { prediction_id: 4, prediction_date: "2026-05-01T10:00:00", risk_score: 0.31, risk_percent: 31, risk_category: "Low" },
    { prediction_id: 2, prediction_date: "2026-04-02T10:00:00", risk_score: 0.31, risk_percent: 31, risk_category: "Low" },
  ],
};

beforeEach(() => setToken("t1"));

test("risk trend chart shows every assessment in date order and the change", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY] });
  renderApp("/dashboard");
  const chart = await screen.findByRole("img", { name: /Risk over time: 31% on 2 Apr 2026, 31% on 1 May 2026, 66% on 12 Jun 2026/ });
  expect(chart).toBeInTheDocument();
  const card = screen.getByRole("region", { name: "Your risk over time" });
  expect(within(card).getByText("35 pts above first")).toBeInTheDocument();
  await userEvent.click(within(card).getByRole("button", { name: "Highest" }));
  expect(within(card).getByText("Same as highest")).toBeInTheDocument();
  // Every assessment is dated on the axis, and the bands carry the system's own thresholds (40 and 70).
  expect(within(card).getByText(/^1 May/)).toBeInTheDocument();
  expect(within(card).getByText(/^12 Jun/)).toBeInTheDocument();
  for (const range of ["0–39%", "40–69%", "70%+"]) expect(within(card).getByText(range)).toBeInTheDocument();
});

test("risk drivers card lists the factors that raise the latest risk", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY], "GET /history/9": [200, RESULT] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "What's driving your risk" });
  expect(await within(card).findByText("Systolic blood pressure")).toBeInTheDocument();
  expect(within(card).getByText("+15.2 pts")).toBeInTheDocument();
  expect(within(card).getByText("140 mmHg")).toBeInTheDocument();
  expect(within(card).getByText("50 years")).toBeInTheDocument();
  expect(within(card).getByText("2 factors add 1 point or more")).toBeInTheDocument();
  expect(within(card).getByText("How It's Calculated").closest("details")).not.toHaveAttribute("open");
  expect(within(card).getByText("Age")).toBeInTheDocument();
  expect(within(card).queryByText("Physical activity")).not.toBeInTheDocument(); // lowers risk, so not a driver
  expect(within(card).getByRole("link", { name: "See Full Explanation" })).toHaveAttribute("href", "/result/9");
});

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const task = (type, text) => ({ type, task: text, steps: ["Step one"] });
const PLAN = {
  plan: { plan_text: "{}", generated_at: "2026-11-14T09:00:00", prediction_id: 9,
    calendar: { format: "calendar", length: 7, start_date: TODAY, weeks: [{ week: 1, theme: "Start", days: [
      { day: 1, date: TODAY, title: "Easy start", blocks: {
        morning: [task("hydration", "Drink water")], afternoon: [task("workout", "Walk 15 minutes")],
        evening: [task("sleep", "Bed by 22:30")] } },
    ] }] } },
  disclaimer: RESULT.disclaimer,
};

test("today's plan shows today's tasks and ticking updates the progress", async () => {
  localStorage.removeItem("cardioxplain_plan_9_2026-11-14T09:00:00");
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY], "GET /action-plan": [200, PLAN] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "Today's plan" });
  expect(await within(card).findByText("0 of 3 done")).toBeInTheDocument();
  await userEvent.click(within(card).getByRole("checkbox", { name: "Workout: Walk 15 minutes" }));
  expect(within(card).getByText("1 of 3 done")).toBeInTheDocument();
  localStorage.removeItem("cardioxplain_plan_9_2026-11-14T09:00:00");
});

test("today's plan starts short, counts every task that is left and can show them all", async () => {
  const plan = structuredClone(PLAN);
  const [day] = plan.plan.calendar.weeks[0].days;
  day.blocks.evening = ["One", "Two", "Three"].map((name) => task("habit", name));
  const key = "cardioxplain_plan_9_2026-11-14T09:00:00";
  localStorage.removeItem(key);
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY], "GET /action-plan": [200, plan] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "Today's plan" });
  expect(await within(card).findByText("5 tasks remaining")).toBeInTheDocument();
  expect(within(card).getAllByRole("checkbox")).toHaveLength(3);
  await userEvent.click(within(card).getAllByRole("checkbox")[0]);
  expect(within(card).getAllByRole("checkbox")[0]).toBeChecked(); // a ticked task stays, so it can be unticked
  expect(within(card).getByText("4 tasks remaining")).toBeInTheDocument();
  await userEvent.click(within(card).getByRole("button", { name: "Show All 5" }));
  expect(within(card).getAllByRole("checkbox")).toHaveLength(5);
  expect(within(card).getByText("1 of 5 done")).toBeInTheDocument();
  expect(within(card).getByText("4 tasks remaining")).toBeInTheDocument(); // the same number, folded or not
  await userEvent.click(within(card).getByRole("button", { name: "Show Fewer" }));
  expect(within(card).getAllByRole("checkbox")).toHaveLength(3); // folded tasks cannot be reached
  expect(card.querySelectorAll("li[inert]")).toHaveLength(2);
  localStorage.removeItem(key);
});

test("a plan or explanation that fails to load is not shown as missing", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY],
    "GET /history/9": [500, { error: "x" }], "GET /action-plan": [500, { error: "x" }] });
  renderApp("/dashboard");
  expect(await screen.findByText(/^Your plan could not be loaded/)).toBeInTheDocument();
  expect(await screen.findByText(/^The explanation could not be loaded/)).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Create My Plan" })).not.toBeInTheDocument();
});

/** A calendar whose first day was `ago` days before today, with one task a day. */
function calendarFrom(ago, length, written = 7) {
  const days = Array.from({ length: written }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago + i);
    return { day: i + 1, date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, title: "Day",
      blocks: { morning: [task("hydration", "Drink water")], afternoon: [], evening: [] } };
  });
  return { plan: { ...PLAN.plan, calendar: { format: "calendar", length, start_date: days[0].date, weeks: [{ week: 1, theme: "Start", days }] } },
    disclaimer: RESULT.disclaimer };
}
const KEY = "cardioxplain_plan_9_2026-11-14T09:00:00";
const TICKED = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => `${i + 1}-morning-0`));

test.each([
  ["ended with tasks left", calendarFrom(10, 7), 3, /^Your plan has ended\. The last day was .+ You ticked 3 of 7 tasks/, "New Assessment", "/assessment"],
  ["ended and fully ticked", calendarFrom(10, 7), 7, /^You completed your plan\. You ticked all 7 tasks/, "New Assessment", "/assessment"],
  ["a 30-day plan between two weeks", calendarFrom(8, 30), 7, /^Week 1 is over\. Generate the next week/, "Continue My Plan", "/plan"],
  ["a 30-day plan that was left after week 1", calendarFrom(40, 30), 7, /^Your plan has ended/, "New Assessment", "/assessment"],
  ["an old text plan", { plan: { ...PLAN.plan, plan_text: "Walk", calendar: null }, disclaimer: "x" }, 0, /older one without daily tasks/, "Open My Plan", "/plan"],
])("today's plan says where the plan stands: %s", async (_, plan, ticked, words, action, href) => {
  localStorage.setItem(KEY, TICKED(ticked));
  // The same with one assessment as with three: the plan does not depend on the number of assessments.
  for (const predictions of [HISTORY.predictions, HISTORY.predictions.slice(0, 1)]) {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions }], "GET /action-plan": [200, plan] });
    const page = renderApp("/dashboard");
    const card = await screen.findByRole("region", { name: "Today's plan" });
    const main = await within(card).findByRole("link", { name: action });
    expect(main).toHaveAttribute("href", href);
    expect(main).toHaveClass("btn-primary");
    expect(card.querySelector(".today-empty p").textContent.trim()).toMatch(words);
    expect(document.querySelectorAll("main .btn-primary")).toHaveLength(1); // one main action on the page
    if (href === "/assessment") expect(within(card).getByRole("link", { name: "Open My Plan" })).toHaveAttribute("href", "/plan");
    page.unmount();
  }
  localStorage.removeItem(KEY);
});

test("an active plan leads to the plan page, and New Assessment stays quiet", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY], "GET /action-plan": [200, PLAN] });
  renderApp("/dashboard");
  expect(await screen.findByRole("link", { name: "Continue My Plan" })).toHaveClass("btn-primary");
  expect(document.querySelectorAll("main .btn-primary")).toHaveLength(1);
});

test("today's plan without a plan links to create one", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY],
    "GET /action-plan": [404, { error: "No health action plan yet." }] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "Today's plan" });
  expect(await within(card).findByRole("link", { name: "Create My Plan" })).toHaveAttribute("href", "/plan");
});

test("tiny effects stay tiny bars, with units, BMI and a calm summary", async () => {
  const small = { ...RESULT, inputs: { ...RESULT.inputs, bmi: 21.46 }, shap: [
    { feature: "weight", label: "Weight", value: 68, shap: 0.002 },
    { feature: "height", label: "Height", value: 178, shap: 0.001 }, { feature: "age", label: "Age", value: 24, shap: -0.2 }] };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY], "GET /history/9": [200, small] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "What's driving your risk" });
  expect(await within(card).findByText("68 kg · BMI 21.5 (healthy range)")).toBeInTheDocument();
  expect(within(card).getByText("178 cm")).toBeInTheDocument(); // BMI is said once, on the weight row
  expect(card.querySelector(".driver-bar span").style.width).toBe("4%"); // 0.2 of the 0-5% scale
  expect(within(card).getByText("No factor adds 1 point or more")).toBeInTheDocument();
});
