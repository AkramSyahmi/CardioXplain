import { screen, within } from "@testing-library/react";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const HISTORY = {
  predictions: [
    { prediction_id: 9, prediction_date: "2026-06-12T08:48:00", risk_score: 0.66, risk_percent: 66, risk_category: "Moderate" },
    { prediction_id: 4, prediction_date: "2026-05-01T10:00:00", risk_score: 0.31, risk_percent: 31, risk_category: "Low" },
    { prediction_id: 2, prediction_date: "2026-04-02T10:00:00", risk_score: 0.4, risk_percent: 40, risk_category: "Moderate" },
  ],
};

beforeEach(() => setToken("t1"));

test("shows stats from history", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY] });
  renderApp("/dashboard");
  expect(await screen.findByText(/Welcome back, Ali!/)).toBeInTheDocument();
  expect(screen.queryByText("Start My First Assessment")).not.toBeInTheDocument();
  const stats = await screen.findByRole("list", { name: "Summary" });
  expect(within(stats).getByText(/Total assessments: 3/)).toBeInTheDocument();
  expect(within(stats).getByText(/Latest risk score: 66%/)).toBeInTheDocument();
  expect(within(stats).getByText(/Risk category: Moderate/)).toBeInTheDocument();
  expect(within(stats).getByText(/Last assessment: 12 Jun 2026/)).toBeInTheDocument();
  expect(within(stats).getByText("35 pts above previous")).toBeInTheDocument();
  expect(within(stats).queryByText("Estimated inputs used.")).not.toBeInTheDocument();
  expect(within(stats).getByText("2 Apr 2026 to 12 Jun 2026")).toBeInTheDocument();
  expect(within(stats).getByText("41 days after previous")).toBeInTheDocument();
  expect(screen.getByText("Showing 3 of 3")).toBeInTheDocument();
  expect(screen.getByText(/All results: average/)).toHaveTextContent("average 45%, lowest 31%, highest 66%"); // 45.7 rounded down
  expect(screen.getByRole("note")).toHaveTextContent(/please see a doctor or clinic/);
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(4); // header + 3
  expect(within(rows[1]).getByRole("link", { name: /^View result of/ })).toHaveAttribute("href", "/result/9");
  expect(screen.getByRole("link", { name: /^New Assessment Check your heart risk/ })).toHaveAttribute("href", "/assessment");
  expect(screen.getByText(/not a medical diagnosis/)).toBeInTheDocument();
});

test("one assessment: a short summary in place of the chart, totals and table", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: HISTORY.predictions.slice(0, 1) }] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "Your starting point" });
  expect(within(card).getByText("12 Jun 2026")).toBeInTheDocument();
  expect(within(card).getByText(/^After your next assessment, your first and latest results are compared here/)).toBeInTheDocument();
  expect(within(card).getByRole("link", { name: "My History" })).toHaveAttribute("href", "/history");
  expect(within(card).queryByText(/66%/)).not.toBeInTheDocument(); // the navy panel already says it
  expect(screen.queryByText(/Total assessments/)).not.toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: /^Risk over time/ })).not.toBeInTheDocument();
});

test("two assessments: first and latest side by side, without calling it a trend", async () => {
  const [latest, first] = HISTORY.predictions;
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [latest, { ...first, older_model: true }] }] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "First and latest" });
  expect(within(card).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["First1 May 202631%Low", "Latest12 Jun 202666%Moderate"]);
  expect(within(card).getByText("Your latest estimate is 66%. That is 35 percentage points higher than your first.")).toBeInTheDocument();
  expect(within(card).getByText(/^Two results cannot show a trend/)).toBeInTheDocument();
  expect(within(card).getByText(/saved before the effect of smoking was added/)).toBeInTheDocument();
  expect(screen.queryByText("35 pts above previous")).not.toBeInTheDocument(); // said once, on this card
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: /^Risk over time/ })).not.toBeInTheDocument();
});

test("a chart with a result from the older model says so", async () => {
  const [latest, middle, first] = HISTORY.predictions;
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [latest, middle, { ...first, older_model: true }] }] });
  renderApp("/dashboard");
  const card = await screen.findByRole("region", { name: "Your risk over time" });
  expect(within(card).getByText(/do not compare them directly with newer ones/)).toBeInTheDocument();
});

test("shows only the latest 5 assessments", async () => {
  const many = Array.from({ length: 7 }, (_, i) => ({ ...HISTORY.predictions[0], prediction_id: 20 - i }));
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: many }] });
  renderApp("/dashboard");
  await screen.findByText(/Welcome back, Ali!/);
  expect(within(await screen.findByRole("table")).getAllByRole("row")).toHaveLength(6);
  expect(screen.getByText(/Total assessments: 7/)).toBeInTheDocument();
});

test("a new user sees three steps and one button instead of empty cards", async () => {
  mockApi({
    "GET /auth/me": [200, { user: USER }],
    "GET /history": [200, { predictions: [], message: "No prediction history found. Please complete a Risk Assessment." }],
  });
  renderApp("/dashboard");
  const start = await screen.findByRole("region", { name: "Three steps to understand your heart risk" });
  expect(within(start).getAllByRole("listitem").map((step) => step.querySelector("h3").textContent)).toEqual(["Assess", "Understand", "Explore"]);
  expect(within(start).getByText(/^CardioXplain estimates your heart risk, explains the reasons/)).toBeInTheDocument();
  expect(within(screen.getByRole("main")).getAllByRole("link", { name: /Assessment/ })).toHaveLength(1);
  expect(within(start).getByRole("link", { name: "Start My First Assessment" })).toHaveAttribute("href", "/assessment");
  expect(screen.getByText(/^Welcome, Ali!/)).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByRole("list", { name: "Summary" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: /^Quick actions/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/risk$/, { selector: ".chip" })).not.toBeInTheDocument(); // no made-up category
});

test("says which measurements were estimated, only when the saved result says so", async () => {
  const fetch = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY],
    "GET /history/9": [200, { ...RESULT, estimated_fields: ["ap_hi", "ap_lo", "gluc"] }] });
  renderApp("/dashboard");
  const note = (await screen.findByText("Estimated inputs used.")).parentElement;
  expect(note).toHaveTextContent("Typical values stood in for blood pressure and glucose, so");
  expect(fetch.mock.calls.filter(([url]) => url === "/api/history/9")).toHaveLength(1); // one request feeds both cards
});

test("shows the API error if history cannot load", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [500, { error: "Something went wrong. Please try again later." }] });
  renderApp("/dashboard");
  expect(await screen.findByText("Something went wrong. Please try again later.")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Recent assessments" })).not.toBeInTheDocument(); // no empty card
});
