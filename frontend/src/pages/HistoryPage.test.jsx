import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { USER, mockApi, renderApp } from "../test/helpers.jsx";

const PREDICTIONS = Array.from({ length: 7 }, (_, i) => ({
  prediction_id: 20 - i, prediction_date: `2026-06-${String(12 - i).padStart(2, "0")}T08:48:00`,
  risk_score: 0.5, risk_percent: 50 - i, risk_category: "Moderate",
}));

beforeEach(() => setToken("t1"));

test("history lists all past results newest first", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: PREDICTIONS }] });
  renderApp("/history");
  const rows = within(await screen.findByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(8); // header + all 7, not just 5
  expect(within(rows[1]).getByText("50%")).toBeInTheDocument();
  expect(within(rows[1]).getByRole("link", { name: "View result of 12 Jun 2026, 08:48" })).toHaveAttribute("href", "/result/20");
  expect(within(rows[7]).getByRole("link", { name: /^View/ })).toHaveAttribute("href", "/result/14");
  expect(screen.queryByRole("button", { name: /delete|edit/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "#" })).not.toBeInTheDocument(); // database id means nothing to users
  expect(screen.getByRole("heading", { name: "Your risk over time" })).toBeInTheDocument();
});

test("a failed load shows the error, not an empty history", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [500, { error: "Something went wrong." }] });
  renderApp("/history");
  expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
  expect(screen.queryByText(/No prediction history/)).not.toBeInTheDocument();
});

test("history shows empty message", async () => {
  mockApi({
    "GET /auth/me": [200, { user: USER }],
    "GET /history": [200, { predictions: [], message: "No prediction history found. Please complete a Risk Assessment." }],
  });
  renderApp("/history");
  expect(await screen.findByText("No prediction history found. Please complete a Risk Assessment.")).toBeInTheDocument();
  const links = within(screen.getByRole("main")).getAllByRole("link", { name: "New Assessment" });
  expect(links).toHaveLength(2); // page header and empty message
  links.forEach((link) => expect(link).toHaveAttribute("href", "/assessment"));
});

test("a long history shows the latest 10 and can show all", async () => {
  const many = Array.from({ length: 23 }, (_, i) => ({ ...PREDICTIONS[0], prediction_id: 50 - i }));
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: many }] });
  renderApp("/history");
  const table = await screen.findByRole("table");
  expect(within(table).getAllByRole("row")).toHaveLength(11); // header + 10
  await userEvent.click(screen.getByRole("button", { name: "Show all 23" }));
  expect(within(table).getAllByRole("row")).toHaveLength(24);
});
