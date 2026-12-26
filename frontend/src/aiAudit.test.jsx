// Older results are kept and told apart from the current model (CHANGES.md #103).
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RESULT, USER, mockApi, renderApp } from "./test/helpers.jsx";

const ME = { "GET /auth/me": [200, { user: USER }] };
beforeEach(() => localStorage.setItem("cardioxplain_token", "one"));
afterEach(() => localStorage.clear());

test.each([[true, 1], [false, 0]])("a result page says when the score is from an earlier model (%s)", async (older_model, notes) => {
  mockApi({ ...ME, [`GET /history/${RESULT.prediction_id}`]: [200, { ...RESULT, older_model, prediction_date: "2026-11-13T10:00:00" }] });
  renderApp(`/result/${RESULT.prediction_id}`);
  await screen.findByRole("heading", { name: "Risk score" });
  expect(screen.queryAllByText("Saved with an earlier model.")).toHaveLength(notes);
});

test("My History says when some scores are from an earlier model", async () => {
  const row = { prediction_id: 1, prediction_date: "2026-11-13T10:00:00", risk_score: 0.77, risk_percent: 77, risk_category: "High" };
  mockApi({ ...ME, "GET /history": [200, { predictions: [{ ...row, older_model: true }] }] });
  renderApp("/history");
  expect(await screen.findByText(/before the effect of smoking was added to the model/)).toBeInTheDocument();
});

test("the simulator names the saved score when it calculates it again", async () => {
  const score = { risk_score: 0.8086, risk_percent: 80, shown_percent: 80.8, risk_category: "High" };
  mockApi({ ...ME, "GET /simulation": [200, { inputs: { ...RESULT.inputs, cigarettes_per_day: 0, drinks_per_week: 0, activity_minutes: 150 } }],
    "POST /simulation": [200, { original: score, simulated: { ...score, shap: RESULT.shap }, saved_percent: 77, change_percent_points: 0,
      narrative: { text: "Text.", source: "llm", language: "en" }, disclaimer: "D." }] });
  renderApp("/simulator");
  const weight = await screen.findByLabelText("Weight (kg)");
  await userEvent.clear(weight);
  await userEvent.type(weight, "81");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  expect(await screen.findByText(/Your saved result was 77.0%/)).toBeInTheDocument();
});
