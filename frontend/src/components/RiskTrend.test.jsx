import { fireEvent, render, screen } from "@testing-library/react";
import RiskTrend, { pickLabels } from "./RiskTrend.jsx";

test("few points: every value is labelled", () => {
  expect(pickLabels([31, 50, 66], (i) => i * 200).sort()).toEqual([0, 1, 2]);
});

test("many points: only key values are labelled and no two labels touch", () => {
  const percents = [58, 77, 15, 91, 77, 15, 91, 46, 47, 86, 86, 86, 86];
  const x = (i) => 26 + i * 22;
  const picked = pickLabels(percents, x);
  expect(picked).toContain(12); // the latest result is always shown
  expect(picked.map((i) => percents[i]).sort()).toEqual([15, 58, 86, 91]); // first, lowest, highest, latest
  picked.forEach((a) => picked.forEach((b) => a === b || expect(Math.abs(x(a) - x(b))).toBeGreaterThanOrEqual(40)));
});

test("pointing at the chart shows that assessment's result and time", () => {
  render(<RiskTrend predictions={[
    { prediction_id: 2, prediction_date: "2026-06-12T08:48:00", risk_percent: 66, risk_category: "Moderate" },
    { prediction_id: 1, prediction_date: "2026-05-01T10:00:00", risk_percent: 31, risk_category: "Low" },
  ]} />);
  fireEvent.pointerDown(screen.getByRole("img", { name: /Risk over time/ }), { clientX: 5 });
  expect(screen.getByText("31% Low")).toBeInTheDocument();
  expect(screen.getByText("1 May 2026, 10:00")).toBeInTheDocument();
});
