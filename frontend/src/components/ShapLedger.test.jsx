import { fireEvent, render, screen, within } from "@testing-library/react";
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

test("smoking row adjusted with Framingham data gets a note (CHANGES.md #29)", () => {
  const smoker = [...SHAP, { feature: "smoke", label: "Smoking", value: 1, shap: 0.08, adjusted: true }];
  render(<ShapLedger shap={smoker} riskScore={0.643} />);
  expect(screen.getByText(/Framingham Heart Study/)).toBeInTheDocument();
});

test("no note when smoking is not adjusted", () => {
  render(<ShapLedger shap={SHAP} riskScore={0.563} />);
  expect(screen.queryByText(/Framingham/)).not.toBeInTheDocument();
});

const TWELVE = ["ap_hi", "cholesterol", "smoke", "active", "ap_lo", "age", "bmi", "gender", "height", "weight", "gluc", "alco"]
  .map((feature, i) => ({ feature, label: feature, value: 1, shap: (i % 2 ? -1 : 1) * (0.12 - i * 0.01) }));

test("a long chart shows the five biggest factors and joins the rest, and the total still adds up", () => {
  const { container } = render(<ShapLedger shap={TWELVE} riskScore={0.6} estimated={["gluc"]} />);
  expect(container.querySelectorAll(".ledger-row")).toHaveLength(7); // 5 factors, the joined row and the total
  const rest = screen.getByText("7 smaller factors").closest("li");
  expect(rest).toHaveTextContent("includes estimated values");
  expect(rest).toHaveTextContent("−4.0 pts"); // -0.07 +0.06 -0.05 +0.04 -0.03 +0.02 -0.01
  const shown = [...container.querySelectorAll(".ledger-row:not(.ledger-total) .ledger-effect")].map((e) => parseFloat(e.textContent.replace("−", "-")));
  expect(shown.reduce((a, b) => a + b)).toBeCloseTo(TWELVE.reduce((sum, item) => sum + item.shap * 100, 0));
  fireEvent.click(screen.getByRole("button", { name: "Show All 12 Factors" }));
  expect(container.querySelectorAll(".ledger-row")).toHaveLength(13);
  expect(screen.queryByText("7 smaller factors")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Show Fewer Factors" })).toHaveAttribute("aria-expanded", "true");
});

test("the five biggest are found even when the list is not in order", () => {
  render(<ShapLedger shap={[...TWELVE].reverse()} riskScore={0.6} />);
  const names = within(screen.getAllByRole("list")[1]).getAllByRole("listitem").map((row) => row.textContent);
  expect(names[0]).toMatch(/^ap_hi/);
  expect(names[4]).toMatch(/^ap_lo/);
});
