import { screen, within } from "@testing-library/react";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const HISTORY = {
  predictions: [
    { prediction_id: 9, prediction_date: "2026-06-12T08:48:00", risk_score: 0.66, risk_percent: 66, risk_category: "Moderate" },
    { prediction_id: 4, prediction_date: "2026-05-01T10:00:00", risk_score: 0.31, risk_percent: 31, risk_category: "Low" },
  ],
};

beforeEach(() => setToken("t1"));

test("shows stats from history", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, HISTORY] });
  renderApp("/dashboard");
  expect(await screen.findByText(/Welcome back, Ali!/)).toBeInTheDocument();
  expect(screen.queryByText("Start My First Assessment")).not.toBeInTheDocument();
  const stats = await screen.findByRole("list", { name: "Summary" });
  expect(within(stats).getByText(/Total assessments: 2/)).toBeInTheDocument();
  expect(within(stats).getByText(/Latest risk score: 66%/)).toBeInTheDocument();
  expect(within(stats).getByText(/Risk category: Moderate/)).toBeInTheDocument();
  expect(within(stats).getByText(/Last assessment: 12 Jun 2026/)).toBeInTheDocument();
  expect(within(stats).getByText("35 pts above previous")).toBeInTheDocument();
  expect(within(stats).queryByText("Estimated inputs used.")).not.toBeInTheDocument();
  expect(within(stats).getByText("1 May 2026 to 12 Jun 2026")).toBeInTheDocument();
  expect(within(stats).getByText("41 days after previous")).toBeInTheDocument();
  expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
  expect(screen.getByText(/All results: average/)).toHaveTextContent("average 48%, lowest 31%, highest 66%"); // 48.5 rounded down
  expect(screen.getByRole("note")).toHaveTextContent(/please see a doctor or clinic/);
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(3); // header + 2
  expect(within(rows[1]).getByRole("link", { name: /^View result of/ })).toHaveAttribute("href", "/result/9");
  expect(screen.getByRole("link", { name: /^New Assessment Check your heart risk/ })).toHaveAttribute("href", "/assessment");
  expect(screen.getByText(/not a medical diagnosis/)).toBeInTheDocument();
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
