import { fireEvent, render, screen } from "@testing-library/react";
import RiskTrend, { pickLabels, smoothPath } from "./RiskTrend.jsx";

const onDesktop = () => vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
afterEach(() => vi.unstubAllGlobals());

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

test("one plain sentence says how the latest result compares with the first", () => {
  const show = (...percents) => render(<RiskTrend predictions={percents.map((risk_percent, i) => (
    { prediction_id: 9 - i, prediction_date: `2026-06-0${9 - i}T08:00:00`, risk_percent, risk_category: "Moderate" }))} />);
  const lower = show(50, 80, 60);
  expect(screen.getByText("Your latest estimate is 50%. That is 10 percentage points lower than your first.")).toBeInTheDocument();
  lower.unmount();
  const higher = show(61, 60);
  expect(screen.getByText("Your latest estimate is 61%. That is 1 percentage point higher than your first.")).toBeInTheDocument();
  higher.unmount();
  const same = show(60, 60);
  expect(screen.getByText("Your latest estimate is 60%, the same as your first.")).toBeInTheDocument();
  same.unmount();
  show(60);
  expect(screen.queryByText(/Your latest estimate/)).not.toBeInTheDocument();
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

test("a crowded desktop chart has a few straight dates, always with the latest", () => {
  onDesktop();
  const { container } = render(<RiskTrend predictions={Array.from({ length: 23 }, (_, i) => (
    { prediction_id: 23 - i, prediction_date: `2026-06-${String(23 - i).padStart(2, "0")}T08:00:00`, risk_percent: 50, risk_category: "Moderate" }))} />);
  const few = [...container.querySelectorAll(".trend-few")];
  expect(few[0]).toHaveTextContent("23 Jun");
  expect(few.length).toBeLessThan(8);
  const places = few.map((label) => Number(label.getAttribute("x")));
  places.slice(1).forEach((place, i) => expect(places[i] - place).toBeGreaterThanOrEqual(84));
});

test("desktop: a very long history stays inside its card, with straight dates and only the key dots", () => {
  onDesktop();
  const { container } = render(<RiskTrend predictions={Array.from({ length: 200 }, (_, i) => (
    { prediction_id: 200 - i, prediction_date: "2026-06-12T08:00:00", risk_percent: 20 + (i % 60), risk_category: "Low" }))} />);
  expect(container.querySelector(".trend-plot")).toHaveStyle({ width: "640px" }); // the card's own width
  expect(container.querySelectorAll(".trend-slanted")).toHaveLength(0);
  expect(container.querySelectorAll(".trend-dot").length).toBeLessThan(8);
  expect(screen.queryByText(/Scroll it sideways/)).not.toBeInTheDocument();
  fireEvent.pointerDown(screen.getByRole("img", { name: /Risk over time/ }), { clientX: 300 });
  expect(container.querySelector(".trend-tip")).toBeInTheDocument(); // every result can still be read
});

test("desktop: threshold lines at 40% and 70% with a legend; phones name the bands instead", () => {
  const result = [{ prediction_id: 1, prediction_date: "2026-05-01T10:00:00", risk_percent: 31, risk_category: "Low" }];
  const phone = render(<RiskTrend predictions={result} />);
  expect(phone.container.querySelectorAll(".band-label")).toHaveLength(3);
  expect(phone.container.querySelector(".trend-threshold")).toBeNull();
  phone.unmount();
  onDesktop();
  const { container } = render(<RiskTrend predictions={result} />);
  expect(container.querySelectorAll(".band-label")).toHaveLength(0);
  expect([...container.querySelectorAll(".trend-threshold")].map((line) => line.textContent)).toEqual(["40%", "70%"]);
  expect(screen.getByRole("list", { name: "Risk categories" })).toHaveTextContent("Low 0–39%Moderate 40–69%High 70%+");
});

test("the smooth line passes through every result and never goes above or below the two it joins", () => {
  const values = [58, 77, 15, 91, 77, 15, 15, 46, 47, 86, 86, 100, 0, 1, 99];
  const numbers = smoothPath(values.map((v, i) => [i * 30, v])).split(/[MC]/).filter(Boolean)
    .map((part) => part.trim().split(/[ ,]+/).map(Number));
  expect(numbers).toHaveLength(values.length);
  numbers.slice(1).forEach(([x1, y1, x2, y2, x3, y3], i) => {
    const [from, to] = [values[i], values[i + 1]];
    expect([x3, y3]).toEqual([(i + 1) * 30, to]);
    expect(x1).toBeLessThan(x2);
    let last = from;
    for (let s = 1; s <= 50; s += 1) {
      const k = s / 50;
      const y = (1 - k) ** 3 * from + 3 * (1 - k) ** 2 * k * y1 + 3 * (1 - k) * k ** 2 * y2 + k ** 3 * to;
      expect((y - last) * Math.sign(to - from)).toBeGreaterThanOrEqual(-1e-9); // only ever moves towards the next result
      last = y;
    }
  });
  expect(smoothPath([[5, 50]])).toBe("M5,50");
});
