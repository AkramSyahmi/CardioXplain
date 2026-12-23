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

test("the latest result is compared with the first one, and 'below highest' is never shown as good news", () => {
  render(<RiskTrend predictions={[60, 80, 50].map((risk_percent, i) => (
    { prediction_id: 3 - i, prediction_date: `2026-06-0${3 - i}T08:00:00`, risk_percent, risk_category: "High" }))} />);
  expect(screen.getByRole("status")).toHaveTextContent("10 pts above first");
  fireEvent.click(screen.getByRole("button", { name: "Highest" }));
  expect(screen.getByRole("status")).toHaveTextContent("20 pts below highest");
  expect(screen.getByRole("status")).not.toHaveClass("trend-down");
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

test("a crowded chart also has a few straight dates for the desktop dashboard, always with the latest", () => {
  const { container } = render(<RiskTrend predictions={Array.from({ length: 23 }, (_, i) => (
    { prediction_id: 23 - i, prediction_date: `2026-06-${String(23 - i).padStart(2, "0")}T08:00:00`, risk_percent: 50, risk_category: "Moderate" }))} />);
  const few = [...container.querySelectorAll(".trend-few")];
  expect(few[0]).toHaveTextContent("23 Jun");
  expect(few.length).toBeLessThan(8);
  const places = few.map((label) => Number(label.getAttribute("x")));
  places.slice(1).forEach((place, i) => expect(places[i] - place).toBeGreaterThanOrEqual(84));
});

test("fit: a very long history stays inside its card, with straight dates and only the key dots", () => {
  const { container } = render(<RiskTrend fit predictions={Array.from({ length: 200 }, (_, i) => (
    { prediction_id: 200 - i, prediction_date: "2026-06-12T08:00:00", risk_percent: 20 + (i % 60), risk_category: "Low" }))} />);
  expect(container.querySelector(".trend-plot")).toHaveStyle({ width: "640px" }); // the card's own width
  expect(container.querySelectorAll(".trend-slanted, .trend-few")).toHaveLength(0);
  expect(container.querySelectorAll(".trend-dot").length).toBeLessThan(8);
  expect(screen.queryByText(/Scroll it sideways/)).not.toBeInTheDocument();
  fireEvent.pointerDown(screen.getByRole("img", { name: /Risk over time/ }), { clientX: 300 });
  expect(container.querySelector(".trend-tip")).toBeInTheDocument(); // every result can still be read
});
