import { render, screen, within } from "@testing-library/react";
import FactorExplanation, { mainFactors } from "./FactorExplanation.jsx";

const factors = (effects) => Object.entries(effects).map(([feature, shap]) => ({ feature, label: feature, value: 1, shap }));
const show = (shap, props) => render(<FactorExplanation shap={shap} riskScore={0.5} riskPercent={50} {...props} />);
const widths = (container) => [...container.querySelectorAll(".main-bar span")].map((bar) => parseFloat(bar.style.width));

test("the biggest factor of each direction is always shown, also when it is small beside the others", () => {
  // Five raisers are bigger than the only one that lowers. The chart before this change hid that one.
  const { up, down } = mainFactors(factors({ a: 0.02, b: 0.2, c: 0.1, d: 0.09, e: 0.08, f: -0.011, g: 0.0001 }));
  expect(up.map((item) => item.feature)).toEqual(["b", "c", "d"]);
  expect(down.map((item) => item.feature)).toEqual(["f"]);
});

test("both sides use one scale, and tiny effects stay tiny bars", () => {
  const first = show(factors({ a: 0.1, b: -0.1, c: 0.05 }));
  expect(widths(first.container)).toEqual([100, 50, 100]);
  first.unmount();
  const { container } = show(factors({ a: 0.004, b: -0.002 }));
  expect(Math.max(...widths(container))).toBeLessThan(10);
});

test("a direction without factors says so", () => {
  const first = show(factors({ a: 0.1, b: -0.0002 }));
  expect(screen.getByText("No factor lowers this estimate by 0.1 points or more.")).toBeInTheDocument();
  first.unmount();
  show(factors({ a: 0, b: 0 }));
  expect(screen.getByText("No factor raises this estimate by 0.1 points or more.")).toBeInTheDocument();
  expect(screen.getByText("No factor lowers this estimate by 0.1 points or more.")).toBeInTheDocument();
});

test("it says the factors are a selection and not causes, and marks estimated values", () => {
  show(factors({ a: 0.1, b: 0.09, c: 0.08, d: 0.07, gluc: -0.02 }), { estimated: ["gluc"] });
  expect(screen.getByText(/These are 4 of the 5 factors the model used/)).toHaveTextContent("not what causes heart disease");
  expect(screen.getByRole("list", { name: "Factors that lowered your estimate" })).toHaveTextContent("Normal (estimated)");
});

test("the smoking note is visible without opening anything, also when smoking is not a main factor", () => {
  const shap = [...factors({ a: 0.1, b: 0.09, c: 0.08 }), { feature: "smoke", label: "Smoking", value: 1, shap: 0.01, adjusted: true }];
  const first = show(shap);
  expect(screen.getByText(/Framingham Heart Study/).closest("details")).toBeNull();
  first.unmount();
  show(factors({ a: 0.1 }));
  expect(screen.queryByText(/Framingham/)).not.toBeInTheDocument();
});

test("the full chart is closed at first and has every factor and the exact table", () => {
  const { container } = show(factors({ a: 0.1, b: 0.09, c: 0.08, d: 0.07, e: -0.02 }));
  const details = screen.getByText("Explore the detailed AI explanation").closest("details");
  expect(details).not.toHaveAttribute("open");
  expect(container.querySelectorAll(".ledger-row")).toHaveLength(6);
  expect(within(screen.getByRole("table", { name: "Factor contributions" })).getAllByRole("row")).toHaveLength(6);
});

test("related measurements that push in opposite directions get a short note in the detailed part", () => {
  const first = show(factors({ weight: -0.016, bmi: 0.022, ap_hi: 0.2, ap_lo: 0.04 }));
  const note = screen.getByText(/^weight and bmi push in opposite directions here/);
  expect(note.closest("details")).toHaveClass("explore-ai");
  expect(note).toHaveTextContent("does not mean that either one causes or prevents heart disease");
  expect(screen.getAllByText(/push in opposite directions/)).toHaveLength(1); // not for the blood pressures
  first.unmount();
  show(factors({ weight: -0.0002, bmi: 0.022 })); // shown as 0.0 points
  expect(screen.queryByText(/push in opposite directions/)).not.toBeInTheDocument();
});

test("a simulated estimate is not called yours", () => {
  show(factors({ a: 0.1, b: -0.1 }), { simulated: true });
  expect(screen.getByRole("list", { name: "Factors that raised the simulated estimate" })).toBeInTheDocument();
  expect(screen.queryByText("Factors that raised your estimate")).not.toBeInTheDocument();
});
