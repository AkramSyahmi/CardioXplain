import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import RiskGauge, { STOPS } from "./RiskGauge.jsx";

test("gauge states percent and category in words", () => {
  render(<RiskGauge percent={69} category="Moderate" />);
  expect(screen.getByRole("img", { name: "Risk gauge: 69 percent, Moderate risk" })).toBeInTheDocument();
  expect(screen.getByText("Moderate risk")).toHaveClass("chip-mod");
});

test("lit ticks follow the percent and the category is never recomputed", () => {
  const { container } = render(<RiskGauge percent={70} category="High" />);
  expect(container.querySelectorAll("line[data-on='true']")).toHaveLength(36); // ticks 0..35 of 51 cover 0-70%
  expect(screen.getByText("High risk")).toHaveClass("chip-high");
  render(<RiskGauge percent={40} category="Moderate" />);
  expect(screen.getByText("Moderate risk")).toHaveClass("chip-mod");
});

test("the gauge uses the risk colours from tokens.css", () => {
  const css = readFileSync("src/styles/tokens.css", "utf8");
  ["low", "mod", "high"].forEach((name, i) => {
    const hex = STOPS[i][1].map((c) => c.toString(16).padStart(2, "0")).join("");
    expect(css).toContain(`--risk-${name}: #${hex};`);
  });
});
