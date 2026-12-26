import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const INPUTS = { ...RESULT.inputs, smoke: 1, active: 0, weight: 92, bmi: 31.83,
  cigarettes_per_day: 20, drinks_per_week: 0, activity_minutes: 60 };
const SIMULATION = {
  original: { risk_score: 0.87, risk_percent: 87, shown_percent: 87, risk_category: "High" },
  simulated: { risk_score: 0.824, risk_percent: 82, shown_percent: 82.4, risk_category: "High",
    inputs: { ...INPUTS, active: 1 }, shap: RESULT.shap },
  change_percent_points: -4.6,
  narrative: { text: "Being active lowers your estimated risk a little.", source: "llm" },
  disclaimer: RESULT.disclaimer,
};

beforeEach(() => setToken("t1"));

function api(extra = {}) {
  return mockApi({ "GET /auth/me": [200, { user: USER }], "GET /simulation": [200, { inputs: INPUTS }], ...extra });
}

test("simulator prefills from latest assessment", async () => {
  api();
  renderApp("/simulator");
  expect(await screen.findByLabelText("Weight (kg)")).toHaveValue(92);
  expect(screen.getByLabelText("Cigarettes per day")).toHaveValue(20);
  expect(screen.getByLabelText("Moderate exercise (min/week)")).toHaveValue(60);
  expect(screen.getByText(/Blood pressure: 140\/90/)).toBeInTheDocument();
  expect(screen.getByText("From your assessment. The simulator does not change these.")).toBeInTheDocument();
});

test("simulator marks values the user did not know as estimated", async () => {
  api({ "GET /simulation": [200, { inputs: INPUTS, estimated_fields: ["ap_hi", "ap_lo"] }],
    "POST /simulation": [200, SIMULATION] });
  renderApp("/simulator");
  expect(await screen.findByText("Blood pressure: 140/90 mmHg (estimated)")).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText("Weight (kg)"));
  await userEvent.type(screen.getByLabelText("Weight (kg)"), "85");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  const table = await screen.findByRole("table", { name: "Factor contributions" });
  expect(table).toHaveTextContent("(estimated)");
});

test("simulator without assessment shows message", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }],
    "GET /simulation": [404, { error: "Please complete a Risk Assessment first." }] });
  renderApp("/simulator");
  expect(await screen.findByText("Please complete a Risk Assessment first.")).toBeInTheDocument();
  expect(within(screen.getByRole("main")).getByRole("link", { name: "New Assessment" })).toHaveAttribute("href", "/assessment");
});

test("a server error is not shown as a missing assessment", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /simulation": [500, { error: "Server problem." }] });
  renderApp("/simulator");
  expect(await screen.findByRole("alert")).toHaveTextContent("Server problem.");
  expect(within(screen.getByRole("main")).queryByRole("link", { name: "New Assessment" })).not.toBeInTheDocument();
  expect(document.title).toBe("What-If Simulator | CardioXplain");
});

test("simulator sends only changed fields and shows before and after", async () => {
  const fetchMock = api({ "POST /simulation": [200, SIMULATION] });
  renderApp("/simulator");
  const minutes = await screen.findByLabelText("Moderate exercise (min/week)");
  await userEvent.clear(minutes);
  await userEvent.type(minutes, "200");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  expect(await screen.findByRole("img", { name: "Risk gauge: 87.0 percent, High risk" })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Risk gauge: 82.4 percent, High risk" })).toBeInTheDocument();
  expect(screen.getByText("The model's estimate is 4.6 percentage points lower in this scenario.")).toBeInTheDocument();
  expect(screen.getByText(/one decimal place, rounded down. Your result page shows 87%/)).toBeInTheDocument();
  expect(screen.getByText("Moderate exercise (min/week): 60 to 200")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Simulation result" })).toHaveFocus();
  expect(screen.getByText(SIMULATION.narrative.text)).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Factor contributions" })).toBeInTheDocument();
  const sent = JSON.parse(fetchMock.mock.calls.find(([url, o]) => url === "/api/simulation" && o.method === "POST")[1].body);
  expect(sent).toEqual({ activity_minutes: 200 });
});

test("a result is marked as outdated until its own values are back or simulated again", async () => {
  api({ "POST /simulation": [200, SIMULATION] });
  renderApp("/simulator");
  const weight = await screen.findByLabelText("Weight (kg)");
  expect(weight).toHaveAccessibleDescription("Same as your assessment");
  await userEvent.clear(weight);
  expect(weight).toHaveAccessibleDescription("Empty: 92 will be used");
  await userEvent.type(weight, "85");
  expect(weight).toHaveAccessibleDescription("Changed from 92");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  await screen.findByText("Weight (kg): 92 to 85");
  expect(screen.queryByText(/You changed the values/)).not.toBeInTheDocument();
  await userEvent.type(weight, "{Backspace}4");
  expect(screen.getByText(/You changed the values after this simulation/)).toBeInTheDocument();
  await userEvent.type(weight, "{Backspace}5");
  expect(screen.queryByText(/You changed the values/)).not.toBeInTheDocument();
});

test("a rejected value is linked to its box", async () => {
  api({ "POST /simulation": [400, { error: "Please correct the highlighted fields.", fields: { weight: "Weight must be between 30 and 200 kg." } }] });
  renderApp("/simulator");
  const weight = await screen.findByLabelText("Weight (kg)");
  await userEvent.clear(weight);
  await userEvent.type(weight, "5");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  await screen.findByText("Please correct the highlighted fields.");
  expect(weight).toBeInvalid();
  expect(weight).toHaveAccessibleDescription(/Weight must be between 30 and 200 kg/);
  expect(weight).toHaveValue(5);
  expect(screen.queryByRole("heading", { name: "Simulation result" })).not.toBeInTheDocument();
});

test("simulator asks for a change before simulating", async () => {
  const fetchMock = api();
  renderApp("/simulator");
  await userEvent.click(await screen.findByRole("button", { name: "Simulate" }));
  expect(screen.getByText("Please change at least one lifestyle value.")).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([, o]) => o.method === "POST")).toBe(false);
});

test("simulator offers a focus for the health plan, never the values", async () => {
  const fetchMock = api({ "POST /simulation": [200, { ...SIMULATION, plan_focus: ["exercise"] }], "POST /action-plan": [503, { error: "x" }], "GET /action-plan": [404, { error: "No health action plan yet." }] });
  renderApp("/simulator");
  const minutes = await screen.findByLabelText("Moderate exercise (min/week)");
  await userEvent.clear(minutes);
  await userEvent.type(minutes, "200");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  expect(await screen.findByText(/It does not use the numbers you tried here/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Go to Health Action Plan" }));
  const choice = await screen.findByRole("checkbox", { name: "More exercise" });
  expect(choice).not.toBeChecked(); // a preference, so the user chooses it
  await userEvent.click(choice);
  await userEvent.click(screen.getByRole("button", { name: "Generate my plan" }));
  const sent = JSON.parse(fetchMock.mock.calls.find(([url, o]) => url === "/api/action-plan" && o.method === "POST")[1].body);
  expect(sent).toEqual({ length: 7, focus: ["exercise"] });
});

test("simulator shows Yes/No for an old assessment without amounts", async () => {
  const old = { ...INPUTS, cigarettes_per_day: null, drinks_per_week: null, activity_minutes: null };
  const fetchMock = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /simulation": [200, { inputs: old }],
    "POST /simulation": [200, SIMULATION] });
  renderApp("/simulator");
  expect(await screen.findByRole("radio", { name: "Smoking: Yes" })).toBeChecked();
  await userEvent.click(screen.getByRole("radio", { name: "Physical activity: Yes" }));
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  expect(await screen.findByText("Physical activity: No to Yes")).toBeInTheDocument();
  const sent = JSON.parse(fetchMock.mock.calls.find(([url, o]) => url === "/api/simulation" && o.method === "POST")[1].body);
  expect(sent).toEqual({ active: 1 });
});

describe("desktop", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} })));
  afterEach(() => vi.unstubAllGlobals());

  test("slider and number box share one value, and Reset brings the assessment back", async () => {
    const fetchMock = api({ "POST /simulation": [200, SIMULATION] });
    renderApp("/simulator");
    const box = await screen.findByLabelText("Cigarettes per day");
    const slider = screen.getByRole("slider", { name: "Cigarettes per day, slider" });
    expect(box).toHaveAccessibleDescription("Your assessment: 20 No change");
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    fireEvent.change(slider, { target: { value: "5" } });
    await waitFor(() => expect(box).toHaveValue(5)); // the number counts to it
    expect(box).toHaveAccessibleDescription("Your assessment: 20 −15 per day");
    await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
    expect(await screen.findByRole("img", { name: "Risk gauge: 82.4 percent, High risk" })).toBeInTheDocument();
    expect(screen.getByText("The model's estimate is 4.6 percentage points lower in this scenario.")).toBeInTheDocument();
    expect(screen.getByText("−4.6")).toBeInTheDocument(); // 87.0 to 82.4
    const values = within(screen.getByRole("list", { name: "Values changed in this scenario" })).getAllByRole("listitem");
    expect(values.map((item) => item.textContent)).toEqual(["Cigarettes per dayAssessment 20 What-if 5"]);
    const sent = JSON.parse(fetchMock.mock.calls.find(([url, o]) => url === "/api/simulation" && o.method === "POST")[1].body);
    expect(sent).toEqual({ cigarettes_per_day: 5 });
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(box).toHaveValue(20));
    expect(screen.queryByRole("heading", { name: "Simulation result" })).not.toBeInTheDocument();
  });

  test("an unchanged estimate says so, and general health advice has its own paragraph", async () => {
    api({ "POST /simulation": [200, { ...SIMULATION, simulated: { ...SIMULATION.simulated, risk_score: 0.87, risk_percent: 87, shown_percent: 87 }, change_percent_points: 0,
      narrative: { text: "The estimate stays the same. The exercise change had no effect. Separately from this estimate, exercise is good for you. "
        + "This is a simulation, not a guarantee. Please talk to a healthcare professional.", source: "llm",
        unchanged_reasons: ["The exercise change made no difference, because both amounts are below 150 minutes."] } }] });
    renderApp("/simulator");
    fireEvent.change(await screen.findByRole("slider", { name: /^Moderate exercise/ }), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Simulate" }));
    expect(await screen.findByText("0.0")).toBeInTheDocument();
    expect(screen.getByText("The model's estimate stays the same in this scenario.")).toBeInTheDocument();
    expect(screen.getByText("The exercise change had no effect.")).toBeInTheDocument();
    // Beside the result: only the reason for what was changed. The general rule stays under the sliders.
    expect(screen.getByText("The exercise change made no difference, because both amounts are below 150 minutes.")).toBeInTheDocument();
    expect(screen.getAllByText(/the model only checks if you reach 150 minutes a week/)).toHaveLength(1);
    expect(screen.getByText(/^Separately from this estimate/)).toBeInTheDocument();
  });

  test("three short steps explain the simulator, and a higher estimate reads as one", async () => {
    api({ "POST /simulation": [200, { ...SIMULATION, original: { risk_score: 0.3997, risk_percent: 39, shown_percent: 39.9, risk_category: "Low" },
      simulated: { ...SIMULATION.simulated, risk_score: 0.4001, risk_percent: 40, shown_percent: 40, risk_category: "Moderate" }, change_percent_points: 0.1 }] });
    renderApp("/simulator");
    const steps = within(await screen.findByRole("list", { name: "How the simulator works" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual(["01AdjustChange one or more lifestyle values.",
      "02SimulateRun the model using your selected values.", "03CompareExplore how the model's estimate changes."]);
    fireEvent.change(screen.getByRole("slider", { name: /^Weight/ }), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Simulate" }));
    expect(await screen.findByRole("img", { name: "Risk gauge: 39.9 percent, Low risk" })).toBeInTheDocument(); // never 40% and Low
    expect(screen.getByRole("img", { name: "Risk gauge: 40.0 percent, Moderate risk" })).toBeInTheDocument();
    expect(screen.getByText("The model's estimate is 0.1 percentage points higher in this scenario.")).toBeInTheDocument();
    expect(screen.getByText("40.0%")).toBeInTheDocument(); // the chart's last row agrees with the gauge
    expect(screen.getByRole("heading", { name: "Simulation result" })).toHaveFocus();
  });

  test("the real value is sent even while the number is still counting", async () => {
    const fetchMock = api({ "POST /simulation": [200, SIMULATION] });
    renderApp("/simulator");
    fireEvent.change(await screen.findByRole("slider", { name: /^Cigarettes/ }), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Simulate" }));
    await screen.findByRole("heading", { name: "Simulation result" });
    const sent = JSON.parse(fetchMock.mock.calls.find(([url, o]) => url === "/api/simulation" && o.method === "POST")[1].body);
    expect(sent).toEqual({ cigarettes_per_day: 5 });
  });

  test("a typed value past the end of the slider is kept and the slider grows to the API's limit", async () => {
    api();
    renderApp("/simulator");
    const box = await screen.findByLabelText("Moderate exercise min/week");
    const slider = screen.getByRole("slider", { name: /^Moderate exercise/ });
    expect(slider).toHaveAttribute("max", "600");
    fireEvent.change(box, { target: { value: "900" } });
    expect(box).toHaveValue(900);
    expect(slider).toHaveAttribute("max", "3000");
  });

  test("an original between two slider steps can be reached again", async () => {
    api({ "GET /simulation": [200, { inputs: { ...INPUTS, weight: 92.3 }, estimated_fields: ["cholesterol"] }] });
    renderApp("/simulator");
    const box = await screen.findByLabelText("Weight kg");
    const slider = screen.getByRole("slider", { name: /^Weight/ });
    expect(slider).toHaveAttribute("min", "20"); // the API's limit
    fireEvent.change(slider, { target: { value: "85" } });
    await waitFor(() => expect(box).toHaveValue(85));
    fireEvent.change(slider, { target: { value: "92" } });
    await waitFor(() => expect(box).toHaveValue(92.3));
    expect(screen.getByText("Cholesterol").parentElement).toHaveTextContent("Estimated");
    expect(screen.getByText("Glucose").parentElement).not.toHaveTextContent("Estimated");
  });
});
