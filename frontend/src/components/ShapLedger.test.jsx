import { render, screen, within } from "@testing-library/react";
import ShapLedger, { ledgerRows } from "./ShapLedger.jsx";

const SHAP = [{ feature: "cholesterol", label: "Cholesterol", value: 3, shap: 0.124 },
  { feature: "ap_hi", label: "Systolic blood pressure", value: 120, shap: -0.031 }];

test("rows add up from the average to the user's risk", () => {
  const { baseline, rows, scale } = ledgerRows(SHAP, 0.563);
  expect(baseline).toBeCloseTo(0.47);
  expect(rows[1].to).toBeCloseTo(0.563);
  expect(scale).toEqual({ lo: 0.4, hi: 0.65 });
});

test("tiny effects still get a valid scale", () => {
  const { scale } = ledgerRows([{ feature: "age", label: "Age", value: 40, shap: 0.0001 }], 0.3001);
  expect(scale.hi).toBeGreaterThan(scale.lo);
});

test("ledger says direction in words and marks estimated values", () => {
  render(<ShapLedger shap={SHAP} riskScore={0.563} estimated={["ap_hi"]} />);
  expect(screen.getByText("+12.4 pts")).toBeInTheDocument();
  expect(screen.getByText("Lowers estimate")).toBeInTheDocument();
  expect(screen.getByText("(estimated)").parentElement).toHaveTextContent("120 mmHg (estimated)");
  expect(screen.getByRole("list", { name: "How to read this chart" })).toHaveTextContent("Start at the dashed line (47%)");
});

test("an effect that rounds to zero is neutral, whatever its sign", () => {
  const { container } = render(<ShapLedger riskScore={0.563}
    shap={[...SHAP, { feature: "smoke", label: "Smoking", value: 0, shap: -0.0003 }]} />);
  expect(screen.getByText("0.0 pts")).toHaveClass("none");
  expect(screen.getByText("No effect")).toBeInTheDocument();
  expect(container.querySelectorAll(".ledger-seg.none")).toHaveLength(1);
});

test("total uses the backend's percent so it matches the gauge", () => {
  render(<ShapLedger shap={SHAP} riskScore={0.3951} riskPercent={39} />);
  expect(screen.getByText("39%")).toBeInTheDocument();
});

test("the smoking row says that an effect was added to the model's own", () => {
  const smoker = [...SHAP, { feature: "smoke", label: "Smoking", value: 1, shap: 0.08, adjusted: true }];
  const { unmount } = render(<ShapLedger shap={smoker} riskScore={0.643} />);
  expect(screen.getByText("Smoking").closest("li")).toHaveTextContent("Yes · model + added effect");
  expect(screen.getByText(/The other rows come from the model only/)).toBeInTheDocument();
  unmount();
  render(<ShapLedger shap={SHAP} riskScore={0.563} />);
  expect(screen.queryByText(/added/)).not.toBeInTheDocument();
});

const TWELVE = ["ap_hi", "cholesterol", "smoke", "active", "ap_lo", "age", "bmi", "gender", "height", "weight", "gluc", "alco"]
  .map((feature, i) => ({ feature, label: feature, value: 1, shap: (i % 2 ? -1 : 1) * (0.12 - i * 0.01) }));

test("every factor has its own row, biggest first, and the rows add up to the estimate", () => {
  const { container } = render(<ShapLedger shap={[...TWELVE].reverse()} riskScore={0.6} />);
  expect(container.querySelectorAll(".ledger-row")).toHaveLength(13); // 12 factors and the total
  const names = within(screen.getAllByRole("list")[1]).getAllByRole("listitem").map((row) => row.textContent);
  expect(names[0]).toMatch(/^ap_hi/);
  expect(names[11]).toMatch(/^alco/);
  const { baseline, rows } = ledgerRows(TWELVE, 0.6);
  expect(baseline + TWELVE.reduce((sum, item) => sum + item.shap, 0)).toBeCloseTo(0.6, 10);
  expect(rows.at(-1).to).toBeCloseTo(0.6, 10);
});
