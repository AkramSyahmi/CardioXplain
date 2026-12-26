// Plan History, one previous plan and the ways to reach them (CHANGES.md #122).
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { setLanguage } from "../i18n.jsx";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const ME = { "GET /auth/me": [200, { user: USER }] };
const MADE = "2026-12-01T09:00:00";
const KEY = `cardioxplain_plan_7_${MADE}`;
const task = (type, text, more) => ({ type, task: text, steps: [`${text} slowly`], ...more });
const days = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, date: `2026-12-0${i + 1}`, title: `Focus ${i + 1}`, blocks: {
  morning: [task("meal", "Oats")], afternoon: [task("workout", "Easy walk", { caution: "Stop if you feel dizzy." })], evening: [task("sleep", "Bed early")] } }));
const old = (more = {}, calendar = {}) => ({ disclaimer: RESULT.disclaimer, is_latest: false,
  assessment: { ...RESULT, prediction_date: "2026-11-30T08:00:00", estimated_fields: ["gluc"] },
  plan: { plan_text: null, generated_at: MADE, prediction_id: 7, from_simulation: false,
    calendar: { format: "calendar", length: 7, weeks: [{ week: 1, theme: "Start", language: "en", days }], ...calendar }, ...more } });
const row = (prediction_id, more) => ({ prediction_id, prediction_date: "2026-12-10T08:00:00", risk_percent: 41, risk_category: "Moderate",
  older_model: false, plan_generated_at: null, ...more });
const LIST = { predictions: [row(9), row(8, { plan_generated_at: "2026-12-05T09:00:00" }), row(7, { plan_generated_at: MADE })] };

beforeEach(() => { localStorage.clear(); setToken("t1"); });
afterEach(() => act(() => setLanguage("en")));

test("Plan History is one click away when the latest assessment has no plan", async () => {
  mockApi({ ...ME, "GET /action-plan": [404, { error: "No health action plan yet." }], "GET /history": [200, LIST] });
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("link", { name: "Plan History" }));
  const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
  expect(rows).toHaveLength(2); // the result without a plan is not listed
  expect(within(rows[1]).getByRole("link", { name: /^View Plan/ })).toHaveAttribute("href", "/plan/7");
  expect(screen.queryByText("Current plan")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Health Action Plan", current: "page" })).toBeInTheDocument(); // the menu
});

test("the list tells no record, nothing ticked and some ticks apart, and marks the current plan", async () => {
  localStorage.setItem("cardioxplain_plan_8_2026-12-05T09:00:00", "[]");
  localStorage.setItem(KEY, '["1-morning-0","2-morning-0"]');
  mockApi({ ...ME, "GET /history": [200, { predictions: [row(9, { plan_generated_at: "2026-12-10T09:00:00" }), ...LIST.predictions.slice(1)] }] });
  renderApp("/plan/history");
  const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
  expect(rows[0]).toHaveTextContent(/Current plan.*Not available in this browser/);
  expect(within(rows[0]).getByRole("link", { name: /^View Plan/ })).toHaveAttribute("href", "/plan");
  expect(rows[1]).toHaveTextContent("0 tasks ticked");
  expect(rows[2]).toHaveTextContent("2 tasks ticked");
});

test("a user without plans is led to the first one", async () => {
  mockApi({ ...ME, "GET /history": [200, { predictions: [row(9)] }] });
  renderApp("/plan/history");
  expect(await screen.findByText("You have not made a health plan yet.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create My Plan" })).toHaveAttribute("href", "/plan");
});

test("a previous plan shows its own assessment, tasks, warnings and locked ticks", async () => {
  localStorage.setItem(KEY, '["1-morning-0"]');
  const api = mockApi({ ...ME, "GET /action-plan/7": [200, old()] });
  renderApp("/plan/7");
  const oats = await screen.findByRole("checkbox", { name: "Meal: Oats" });
  expect(oats).toBeChecked();
  expect(oats).toBeDisabled();
  await userEvent.click(oats);
  expect(localStorage.getItem(KEY)).toBe('["1-morning-0"]');
  expect(screen.getByRole("note")).toHaveTextContent("This is a previous plan, so it is read-only.");
  const facts = within(screen.getByRole("list", { name: "About this plan" }));
  expect(facts.getByText("Assessment result: 41%, Moderate")).toBeInTheDocument();
  expect(facts.getByText("Your progress: 1 of 21 tasks done")).toBeInTheDocument();
  expect(screen.getByText("Stop if you feel dizzy.")).toBeInTheDocument();
  expect(screen.getByText(RESULT.disclaimer)).toBeInTheDocument();
  expect(screen.getByText("140 mmHg")).toBeInTheDocument();
  expect(screen.getByText("Glucose level").nextSibling).toHaveTextContent("Normal (estimated)");
  expect(screen.getByRole("link", { name: "View Assessment Result" })).toHaveAttribute("href", "/result/7");
  expect(screen.queryByRole("button", { name: /generate/i })).not.toBeInTheDocument();
  expect(screen.queryByText("Make a new plan")).not.toBeInTheDocument();
  expect(api.mock.calls.every(([, options]) => (options.method ?? "GET") === "GET")).toBe(true);
});

test.each([["no record", null], ["a broken record", "{oops"]])("%s of ticks is never shown as zero", async (_, saved) => {
  if (saved) localStorage.setItem(KEY, saved);
  mockApi({ ...ME, "GET /action-plan/7": [200, old()] });
  renderApp("/plan/7");
  expect(await screen.findByText("Your progress: Not available")).toBeInTheDocument();
  expect(screen.getByText(/It does not mean that nothing was done/)).toBeInTheDocument();
  expect(screen.queryAllByRole("checkbox")).toEqual([]);
  expect(document.body).not.toHaveTextContent(/0 of \d+/);
  expect(screen.getByText("Oats")).toBeInTheDocument();
});

test("an empty record is shown as zero, and opening a plan does not write one", async () => {
  mockApi({ ...ME, "GET /action-plan/7": [200, old()] });
  const first = renderApp("/plan/7");
  await screen.findByText("Your progress: Not available");
  expect(localStorage.getItem(KEY)).toBe(null);
  first.unmount();
  localStorage.setItem(KEY, "[]");
  renderApp("/plan/7");
  expect(await screen.findByText("Your progress: 0 of 21 tasks done")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Meal: Oats" })).not.toBeChecked();
});

test("a new plan starts its record of ticks in this browser", async () => {
  mockApi({ ...ME, "GET /action-plan": [404, { error: "No health action plan yet." }], "POST /action-plan": [201, old()] });
  renderApp("/plan");
  await userEvent.click(await screen.findByRole("button", { name: "Generate my plan" }));
  await screen.findByRole("heading", { name: "Week 1: Start" });
  expect(localStorage.getItem(KEY)).toBe("[]");
});

test("older kinds of plans: text only, simulated values, unfinished 30 days", async () => {
  mockApi({ ...ME, "GET /action-plan/7": [200, old({ calendar: null, plan_text: "**Walk** daily" })] });
  const first = renderApp("/plan/7");
  expect(await screen.findByText("Walk")).toBeInTheDocument();
  expect(screen.getByText("This older plan has no tasks to tick.")).toBeInTheDocument();
  first.unmount();
  mockApi({ ...ME, "GET /action-plan/7": [200, old({ from_simulation: true }, { length: 30 })] });
  renderApp("/plan/7");
  expect(await screen.findByText(/made from values you tried in the What-If Simulator/)).not.toHaveTextContent("below");
  expect(screen.getByText(/7 of 30 days were generated/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Generate Week/ })).not.toBeInTheDocument();
});

test("the plan of the latest result always opens as the active plan", async () => {
  mockApi({ ...ME, "GET /action-plan/7": [200, { ...old(), is_latest: true }], "GET /action-plan": [200, old()] });
  renderApp("/plan/7");
  expect(await screen.findByRole("heading", { name: "Health Action Plan" })).toBeInTheDocument();
  expect(await screen.findByRole("checkbox", { name: "Meal: Oats" })).toBeEnabled();
});

test("another person's plan looks like a missing one", async () => {
  mockApi({ ...ME, "GET /action-plan/7": [404, { error: "Prediction not found." }] });
  renderApp("/plan/7");
  expect(await screen.findByRole("alert")).toHaveTextContent("Prediction not found.");
  expect(screen.getAllByRole("link", { name: "Plan History" })[0]).toHaveAttribute("href", "/plan/history");
});

test("a previous plan is translated through its own address", async () => {
  act(() => setLanguage("ms"));
  const malay = { ...old().plan, calendar: { ...old().plan.calendar, weeks: [{ week: 1, theme: "Mula", language: "ms", days }] } };
  mockApi({ ...ME, "GET /action-plan/7": [200, old()], "POST /action-plan/7/translate": [200, { plan: malay }] });
  renderApp("/plan/7");
  expect(await screen.findByRole("heading", { name: "Minggu 1: Mula" })).toBeInTheDocument();
  expect(screen.getByRole("note")).toHaveTextContent("Ini ialah pelan terdahulu, jadi pelan ini hanya boleh dibaca.");
});

test("My History links to each plan, the dashboard table does not", async () => {
  mockApi({ ...ME, "GET /history": [200, { predictions: [row(9, { plan_generated_at: MADE }), row(8), row(7, { plan_generated_at: MADE })] }] });
  const first = renderApp("/history");
  await screen.findByRole("table");
  expect(screen.getAllByRole("link", { name: /^View Plan/ }).map((a) => a.getAttribute("href"))).toEqual(["/plan", "/plan/7"]);
  first.unmount();
  renderApp("/dashboard");
  await screen.findByRole("table");
  expect(screen.queryByRole("link", { name: /^View Plan/ })).not.toBeInTheDocument();
});

test("an older result leads to its own plan, also when the browser kept it from the form", async () => {
  const saved = { ...RESULT, prediction_date: "2026-12-01T08:00:00", is_latest: false, plan_generated_at: MADE };
  mockApi({ ...ME, "GET /history/7": [200, saved] });
  const first = renderApp({ pathname: "/result/7", state: { result: { ...RESULT, prediction_date: saved.prediction_date }, user_id: 1 } });
  expect(await screen.findByRole("link", { name: /^View This Plan/ })).toHaveAttribute("href", "/plan/7");
  first.unmount();
  mockApi({ ...ME, "GET /history/7": [200, { ...saved, plan_generated_at: null }] });
  const second = renderApp("/result/7");
  expect(await screen.findByRole("link", { name: /Your current plan, for your latest result/ })).toHaveAttribute("href", "/plan");
  second.unmount();
  mockApi({ ...ME, "GET /history/7": [200, { ...saved, is_latest: true }] });
  renderApp("/result/7");
  expect(await screen.findByRole("link", { name: /Daily tasks based on your result/ })).toHaveAttribute("href", "/plan");
});
