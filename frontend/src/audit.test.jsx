// Regression tests for the functional audit (CHANGES.md #102).
import { screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { apiRequest } from "./api.js";
import { ADMIN, RESULT, USER, mockApi, renderApp } from "./test/helpers.jsx";

const TOKEN = "cardioxplain_token";
const HISTORY = [200, { predictions: [], message: "No prediction history found. Please complete a Risk Assessment." }];

beforeEach(() => localStorage.setItem(TOKEN, "one"));
afterEach(() => localStorage.clear());

function otherTab(token) {
  if (token) localStorage.setItem(TOKEN, token);
  else localStorage.removeItem(TOKEN);
  act(() => { window.dispatchEvent(new StorageEvent("storage", { key: TOKEN })); });
}

test("another account signing in from another tab replaces this tab's account and its form", async () => {
  let me = USER;
  mockApi({ "GET /auth/me": () => [200, { user: me }], "GET /history": HISTORY });
  renderApp("/assessment");
  await userEvent.type(await screen.findByLabelText(/^Age/), "50");
  me = { ...USER, user_id: 9, full_name: "Siti Aminah" };
  otherTab("two");
  expect(await screen.findByText("Siti Aminah")).toBeInTheDocument();
  expect(screen.getByLabelText(/^Age/)).toHaveValue(null); // Ali's answers must not be saved as Siti's
});

test("signing out in another tab signs this tab out", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": HISTORY });
  renderApp("/history");
  await screen.findByRole("heading", { name: "My History" });
  otherTab(null);
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
});

test("an administrator who lost the role leaves the administrator pages at the next request", async () => {
  let me = ADMIN;
  const denied = [403, { error: "You do not have permission to access this page." }];
  mockApi({ "GET /auth/me": () => [200, { user: me }], "GET /history": HISTORY,
    "GET /admin/users": () => { me = { ...ADMIN, role: "general_user", privacy_accepted: true }; return denied; } });
  renderApp("/admin/users");
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
});

test("a late 401 for an old login does not remove the new one", async () => {
  mockApi({ "GET /slow": () => { localStorage.setItem(TOKEN, "two"); return [401, { error: "Please log in again." }]; } });
  await expect(apiRequest("/slow")).rejects.toThrow("Please log in again.");
  expect(localStorage.getItem(TOKEN)).toBe("two");
});

test("Back never shows the result or the What-If values of the account that signed out", async () => {
  mockApi({ "GET /auth/me": [200, { user: { ...USER, user_id: 9 } }], "GET /history/7": [404, { error: "Prediction not found." }],
    "GET /action-plan": [404, { error: "No health action plan yet." }] });
  const { unmount } = renderApp({ pathname: "/result/7", state: { result: RESULT, user_id: USER.user_id } });
  expect(await screen.findByText("Prediction not found.")).toBeInTheDocument();
  expect(screen.queryByText("Risk score")).not.toBeInTheDocument();
  unmount();
  renderApp({ pathname: "/plan", state: { focus: ["smoking"], user_id: USER.user_id } });
  expect(await screen.findByRole("button", { name: "Generate my plan" })).toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: "Fewer cigarettes" })).not.toBeInTheDocument();
});

test("phones also say when an estimate changed by less than 0.1 points", async () => {
  const score = (risk_score) => ({ risk_score, risk_percent: 41, shown_percent: 41.2, risk_category: "Moderate" });
  mockApi({ "GET /auth/me": [200, { user: USER }],
    "GET /simulation": [200, { inputs: { ...RESULT.inputs, cigarettes_per_day: 0, drinks_per_week: 0, activity_minutes: 150 } }],
    "POST /simulation": [200, { original: score(0.4123), simulated: { ...score(0.4126), shap: RESULT.shap }, change_percent_points: 0,
      narrative: { text: "Text.", source: "llm", language: "en" }, disclaimer: "D." }] });
  renderApp("/simulator");
  const weight = await screen.findByLabelText("Weight (kg)");
  await userEvent.clear(weight);
  await userEvent.type(weight, "81");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  expect(await screen.findByText(/changes by less than 0.1 percentage points/)).toBeInTheDocument();
});

test("correcting the first blood pressure number removes the message on the second", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  const wrong = "Diastolic blood pressure cannot be higher than systolic blood pressure.";
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": HISTORY,
    "POST /predict": [400, { error: "Please correct the highlighted fields.", fields: { ap_lo: wrong } }] });
  renderApp("/assessment");
  await userEvent.click(await screen.findByRole("button", { name: "Predict Risk" }));
  expect(await screen.findByText(wrong)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText(/^Systolic/), "130");
  await waitFor(() => expect(screen.queryByText(wrong)).not.toBeInTheDocument());
  vi.unstubAllGlobals();
});

test("scrolling after an account row has gone does not break the page", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  const made = { user_id: 3, full_name: "Ali Ahmad", email: "ali@mail.com", role: "general_user", status: "active", created_at: "2026-06-02T10:00:00" };
  mockApi({ "GET /auth/me": [200, { user: ADMIN }], "GET /admin/users": [200, { users: [made] }] });
  const { unmount } = renderApp("/admin/users");
  await screen.findByText("Ali Ahmad");
  act(() => { document.getElementById("menu-3").dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" })); });
  const problems = [];
  const note = (event) => { event.preventDefault(); problems.push(event.message); };
  window.addEventListener("error", note);
  unmount();
  window.dispatchEvent(new Event("scroll"));
  window.removeEventListener("error", note);
  vi.unstubAllGlobals();
  expect(problems).toEqual([]);
});
