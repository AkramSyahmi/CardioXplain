import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

beforeEach(() => setToken("t1"));

async function fillForm() {
  await userEvent.type(screen.getByLabelText("Age (years)"), "50");
  await userEvent.selectOptions(screen.getByLabelText("Gender"), "male");
  await userEvent.type(screen.getByLabelText("Height (cm)"), "170");
  await userEvent.type(screen.getByLabelText("Weight (kg)"), "80");
  await userEvent.type(screen.getByLabelText("Systolic blood pressure (mmHg)"), "140");
  await userEvent.type(screen.getByLabelText("Diastolic blood pressure (mmHg)"), "90");
  await userEvent.selectOptions(screen.getByLabelText("Cholesterol level"), "2");
  await userEvent.selectOptions(screen.getByLabelText("Glucose level"), "1");
  await userEvent.type(screen.getByLabelText("Cigarettes per day"), "0");
  await userEvent.type(screen.getByLabelText("Alcoholic drinks per week"), "0");
  await userEvent.type(screen.getByLabelText("Moderate exercise (minutes per week)"), "200");
}

test("assessment shows BMI from height and weight", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/assessment");
  expect(await screen.findByText("BMI: enter height and weight")).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Height (cm)"), "170");
  await userEvent.type(screen.getByLabelText("Weight (kg)"), "80");
  expect(screen.getByText("27.68").parentElement).toHaveTextContent("Your BMI: 27.68");
});

test("assessment shows help text for unsure users", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/assessment");
  expect(await screen.findByText(/^If you are unsure, choose "I don't know"/)).toBeInTheDocument();
  expect(screen.getByLabelText("Glucose level")).toHaveAccessibleDescription(/^If you are unsure/); // one text for both boxes
  expect(screen.getByText(/systolic is the first, diastolic the second/)).toBeInTheDocument();
});

test("assessment sends the form and goes to the result page", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "POST /predict": [201, RESULT] });
  renderApp("/assessment");
  await screen.findByLabelText("Age (years)");
  await fillForm();
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  expect(await screen.findByRole("heading", { name: "Assessment Result" })).toBeInTheDocument();
  const body = JSON.parse(api.mock.calls.find(([url]) => url === "/api/predict")[1].body);
  expect(body).toEqual({ age: 50, gender: "male", height: 170, weight: 80, ap_hi: 140, ap_lo: 90,
    cholesterol: 2, gluc: 1, cigarettes_per_day: 0, drinks_per_week: 0, activity_minutes: 200 });
});

describe("a plan that a new result would make read-only", () => {
  const day = (n, offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return { day: n, date: date.toLocaleDateString("en-CA"), title: "Day", blocks: { morning: [{ type: "meal", task: "Oats", steps: [] }], afternoon: [], evening: [] } };
  };
  const planFrom = (offset) => ({ plan: { plan_text: null, generated_at: "2026-12-01T09:00:00", prediction_id: 7,
    calendar: { format: "calendar", length: 7, weeks: [{ week: 1, theme: "Start", days: Array.from({ length: 7 }, (_, i) => day(i + 1, offset + i)) }] } } });
  const KEY = "cardioxplain_plan_7_2026-12-01T09:00:00";
  const WARNING = /that plan becomes read-only\. You can still open it in Plan History/;
  afterEach(() => localStorage.removeItem(KEY));

  test("is named before the form, with a way back, and the form still works", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, planFrom(-2)], "POST /predict?check=1": [200, { valid: true }], "POST /predict": [201, RESULT] });
    localStorage.setItem(KEY, '["1-morning-0"]');
    renderApp("/assessment");
    const note = (await screen.findByText(WARNING)).closest("[role=note]");
    expect(note).toHaveTextContent(/^Your health plan runs until .+ you cannot tick more tasks or add weeks\./);
    expect(note.querySelector("a")).toHaveAttribute("href", "/plan");
    await fillForm();
    const posts = () => api.mock.calls.filter(([, options]) => options?.method === "POST").map(([url]) => url);
    await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
    let dialog = await screen.findByRole("dialog", { name: "Start a new assessment?" });
    expect(posts()).toEqual(["/api/predict?check=1"]); // nothing is saved yet
    expect(within(dialog).getByRole("button", { name: "Keep Current Plan" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep Current Plan" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Age (years)")).toHaveValue(50); // cancelling keeps every answer
    expect(screen.getByLabelText("Moderate exercise (minutes per week)")).toHaveValue(200);
    expect(screen.getByRole("button", { name: "Predict Risk" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
    dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit Assessment" }));
    expect(await screen.findByRole("heading", { name: "Assessment Result" })).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBe('["1-morning-0"]'); // the ticks are not touched
    expect(posts()).toEqual(["/api/predict?check=1", "/api/predict?check=1", "/api/predict"]);
  });

  test("a form with mistakes shows them first, without the question", async () => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, planFrom(-2)],
      "POST /predict?check=1": [400, { error: "Please correct the highlighted fields.", fields: { age: "Age is wrong." } }] });
    renderApp("/assessment");
    await screen.findByText(WARNING);
    await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
    expect(await screen.findByText("Age is wrong.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("an old text plan is named too", async () => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, { plan: { plan_text: "Walk", calendar: null, generated_at: "x", prediction_id: 7 } }] });
    renderApp("/assessment");
    expect((await screen.findByText(WARNING)).textContent).toMatch(/^You have a saved health plan\./);
  });

  test.each([["ended", -10, 2], ["finished early", -2, 7]])("no warning for a plan that is %s", async (_, offset, ticked) => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /action-plan": [200, planFrom(offset)] });
    localStorage.setItem(KEY, JSON.stringify(Array.from({ length: ticked }, (_, i) => `${i + 1}-morning-0`)));
    renderApp("/assessment");
    await screen.findByLabelText("Age (years)");
    await vi.waitFor(() => expect(api.mock.calls.some(([url]) => url === "/api/action-plan")).toBe(true));
    await new Promise((done) => setTimeout(done, 30));
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });
});

test("assessment shows field errors from the API", async () => {
  mockApi({
    "GET /auth/me": [200, { user: USER }],
    "POST /predict": [400, { error: "Please correct the highlighted fields.",
      fields: { ap_hi: "Systolic blood pressure must be between 60 and 300 mmHg." } }],
  });
  renderApp("/assessment");
  await screen.findByLabelText("Age (years)");
  await fillForm();
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  expect(await screen.findByText("Please correct the highlighted fields.")).toBeInTheDocument();
  expect(screen.getByLabelText("Systolic blood pressure (mmHg)")).toBeInvalid();
  expect(screen.getByLabelText("Systolic blood pressure (mmHg)"))
    .toHaveAccessibleDescription(/^Systolic blood pressure must be between 60 and 300 mmHg/);
  expect(screen.getByLabelText("Age (years)")).toBeValid();
});

test("desktop: goes to the first wrong field and clears its message once edited", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
  mockApi({
    "GET /auth/me": [200, { user: USER }],
    "POST /predict": [400, { error: "Please correct the highlighted fields.",
      fields: { ap_hi: "Systolic is wrong.", height: "Height is wrong." } }],
  });
  renderApp("/assessment");
  await screen.findByLabelText("Age (years)");
  await fillForm();
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  await screen.findByText("Height is wrong.");
  expect(screen.getByLabelText("Height (cm)")).toHaveFocus();
  await userEvent.type(screen.getByLabelText("Height (cm)"), "1");
  expect(screen.queryByText("Height is wrong.")).not.toBeInTheDocument();
  expect(screen.getByText("Please correct the highlighted fields.")).toBeInTheDocument();
  await userEvent.click(screen.getByLabelText("I don't know my blood pressure"));
  expect(screen.queryByText("Systolic is wrong.")).not.toBeInTheDocument();
  expect(screen.queryByText("Please correct the highlighted fields.")).not.toBeInTheDocument();
  vi.unstubAllGlobals();
});

test("assessment button disabled while waiting", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }] });
  const real = api.getMockImplementation();
  api.mockImplementation((url, options) => (url === "/api/predict" ? new Promise(() => {}) : real(url, options)));
  renderApp("/assessment");
  await screen.findByLabelText("Age (years)");
  await fillForm();
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  const button = screen.getByRole("button", { name: /Analysing/ });
  expect(button).toBeDisabled();
  await userEvent.click(button);
  expect(api.mock.calls.filter(([url]) => url === "/api/predict")).toHaveLength(1);
});

test("unknown blood pressure and cholesterol are sent as unknown", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "POST /predict": [201, RESULT] });
  renderApp("/assessment");
  await screen.findByLabelText("Age (years)");
  await fillForm();
  await userEvent.click(screen.getByLabelText("I don't know my blood pressure"));
  expect(screen.getByLabelText("Systolic blood pressure (mmHg)")).toBeDisabled();
  expect(screen.getByLabelText("Diastolic blood pressure (mmHg)")).toBeDisabled();
  expect(screen.queryByText(/"Normal" will be used/)).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Cholesterol level"), "unknown");
  expect(screen.getByText(/"Normal" will be used/)).toBeInTheDocument();
  expect(screen.getByText("Estimated inputs:").parentElement).toHaveTextContent("stand in for blood pressure and cholesterol.");
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  await screen.findByRole("heading", { name: "Assessment Result" });
  const body = JSON.parse(api.mock.calls.find(([url]) => url === "/api/predict")[1].body);
  expect(body).toMatchObject({ ap_hi: "unknown", ap_lo: "unknown", cholesterol: "unknown", gluc: 1, age: 50 });
});

test("lifestyle questions explain what to enter", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/assessment");
  expect(await screen.findByText("Enter 0 if you do not smoke.")).toBeInTheDocument();
  expect(screen.getByText(/150 minutes or more a week counts as active/)).toBeInTheDocument();
  expect(screen.getByText(/One drink = a can of beer, a glass of wine or a shot/)).toBeInTheDocument();
});
