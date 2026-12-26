import { screen, within } from "@testing-library/react";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

beforeEach(() => setToken("t1"));

test("result page loads from API after refresh", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, RESULT] });
  renderApp("/result/7");
  expect(await screen.findByText("41%")).toBeInTheDocument();
  expect(api.mock.calls.some(([url]) => url === "/api/history/7")).toBe(true);
});

test("result view shows score, factors and narrative", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, RESULT] });
  renderApp("/result/7");
  expect(await screen.findByText("Moderate risk")).toBeInTheDocument();
  const table = screen.getByRole("table", { name: "Factor contributions" });
  const rows = within(table).getAllByRole("row");
  expect(within(rows[1]).getByText("Systolic blood pressure")).toBeInTheDocument();
  expect(within(rows[1]).getByText("+15.2 pts")).toBeInTheDocument();
  expect(within(rows[1]).getByText("Raises estimate")).toBeInTheDocument();
  expect(within(rows[2]).getByText("−3.1 pts")).toBeInTheDocument();
  expect(within(rows[2]).getByText("Lowers estimate")).toBeInTheDocument();
  expect(screen.getByText(RESULT.narrative.text)).toBeInTheDocument();
  expect(screen.getByText(RESULT.disclaimer)).toBeInTheDocument();
  expect(screen.getByText(/present now, not a forecast/)).toBeInTheDocument();
  expect(within(screen.getByRole("list", { name: "Factors that raised your estimate" })).getAllByRole("listitem")[0]).toHaveTextContent("Systolic blood pressure140 mmHg+15.2 pts");
  expect(screen.getByRole("list", { name: "Factors that lowered your estimate" })).toHaveTextContent("Physical activityYes−3.1 pts");
  expect(screen.getByText("Explore the detailed AI explanation").closest("details")).not.toHaveAttribute("open");
  expect(screen.queryByText(/Less reliable at your age/)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open What-If Simulator" })).toHaveAttribute("href", "/simulator");
});

test("result view shows shap_error when shap is null", async () => {
  const noShap = { ...RESULT, shap: null, shap_error: "The explanation could not be generated. Please try the assessment again." };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, noShap] });
  renderApp("/result/7");
  expect(await screen.findByText(noShap.shap_error)).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});

test("result page shows not found message", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/99": [404, { error: "Prediction not found." }] });
  renderApp("/result/99");
  expect(await screen.findByText("Prediction not found.")).toBeInTheDocument();
});

test("estimated result shows a warning and marks estimated factors", async () => {
  const estimated = { ...RESULT, estimated_fields: ["ap_hi", "ap_lo"], inputs: { ...RESULT.inputs, ap_hi: 120, ap_lo: 80 },
    shap: [{ feature: "ap_hi", label: "Systolic blood pressure", value: 120, shap: 0.05 }, ...RESULT.shap.slice(1)] };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, estimated] });
  renderApp("/result/7");
  const warning = (await screen.findByText(/Estimated result/)).closest("p");
  expect(warning).toHaveTextContent("120/80 mmHg");
  const row = within(screen.getByRole("table", { name: "Factor contributions" })).getAllByRole("row")[1];
  expect(within(row).getAllByRole("cell")[1]).toHaveTextContent("120 mmHg (estimated)");
});

test("result without estimated fields shows no warning", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, { ...RESULT, estimated_fields: [] }] });
  renderApp("/result/7");
  await screen.findByText("41%");
  expect(screen.queryByText(/Estimated result/)).not.toBeInTheDocument();
});

test("an age outside the training data is pointed out", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, { ...RESULT, inputs: { ...RESULT.inputs, age: 23 } }] });
  renderApp("/result/7");
  expect((await screen.findByText("Less reliable at your age.")).closest("p")).toHaveTextContent("aged 30 to 65, and you entered 23");
});

test("result shows lifestyle amounts and how the model uses them", async () => {
  const withAmounts = { ...RESULT, inputs: { ...RESULT.inputs, cigarettes_per_day: 20, drinks_per_week: 3, activity_minutes: 60 } };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, withAmounts] });
  renderApp("/result/7");
  const inputs = await screen.findByRole("region", { name: "Your inputs" });
  expect(inputs).toHaveTextContent("20cigarettes a day");
  expect(inputs).toHaveTextContent("3 drinks per week");
  expect(inputs).toHaveTextContent("60min a week");
  expect(within(inputs).getByText(/Cigarettes per day change the score/)).toBeInTheDocument();
});

test("saved result without SHAP explains why the chart is missing", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, { ...RESULT, shap: null }] });
  renderApp("/result/7");
  expect(await screen.findByText("No explanation was saved for this result.")).toBeInTheDocument();
});

test("a new result from the form is shown at once and then gets its saved date", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, { ...RESULT, prediction_date: "2026-12-23T10:30:00" }] });
  renderApp({ pathname: "/result/7", state: { result: RESULT, user_id: 1 } });
  expect(await screen.findByText(/23 Dec 2026, 10:30/)).toBeInTheDocument();
  expect(screen.getByText("41%")).toBeInTheDocument();
  expect(api.mock.calls.filter(([url]) => url === "/api/history/7")).toHaveLength(1);
});

test("desktop: the score comes first, then its meaning, the numbers, the chart and the next steps", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, { ...RESULT, estimated_fields: ["ap_hi"], inputs: { ...RESULT.inputs, age: 23 } }] });
  renderApp("/result/7");
  await screen.findByRole("img", { name: /^Risk gauge: 41 percent/ });
  const names = within(screen.getByRole("main")).getAllByRole("region").map((part) => part.getAttribute("aria-label") ?? document.getElementById(part.getAttribute("aria-labelledby")).textContent);
  expect(names).toEqual(["Risk score", "In plain words", "Your inputs", "What influenced your estimate?", "Try healthier habits in the What-If Simulator", "More to explore"]);
  expect(screen.getByText("Estimated result.")).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "In plain words" })).getByRole("note")).toHaveTextContent("Estimated, not measured: blood pressure 120/80 mmHg.");
  expect(screen.getByText("Less reliable at your age.")).toBeInTheDocument();
  expect(screen.getByText(RESULT.disclaimer)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open What-If Simulator" })).toHaveAttribute("href", "/simulator");
  vi.unstubAllGlobals();
});
