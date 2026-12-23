import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { USER, mockApi, renderApp } from "../test/helpers.jsx";

beforeEach(() => setToken("t1"));

test("current page link is marked and every link stays available", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/dashboard");
  const nav = await screen.findByRole("navigation", { name: "Main" });
  expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  expect(within(nav).getByRole("link", { name: "Care Navigator" })).not.toHaveAttribute("aria-current");
  expect(screen.getByRole("button", { name: "Sign Out" })).toBeInTheDocument();
});

test("the menu is grouped into Overview and Health Tools", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/dashboard");
  const nav = await screen.findByRole("navigation", { name: "Main" });
  const names = (group) => within(within(nav).getByRole("group", { name: group })).getAllByRole("link").map((link) => link.textContent);
  expect(names("Overview")).toEqual(["Dashboard", "New Assessment", "My History"]);
  expect(names("Health Tools")).toEqual(["What-If Simulator", "Health Action Plan", "Care Navigator"]);
});

test("clicking the logo goes to the user's home page", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/navigator");
  await userEvent.click(await screen.findByRole("link", { name: "CardioXplain home" }));
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
});

test("every page after login has a footer with the disclaimer", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/dashboard");
  const footer = await screen.findByRole("contentinfo");
  expect(within(footer).getByText(/Results are not a medical diagnosis/)).toBeInTheDocument();
  expect(within(footer).getByText(/Final Year Project, Universiti Malaysia Pahang Al-Sultan Abdullah \(UMPSA\)/)).toBeInTheDocument();
  expect(within(footer).getByText("XAI-Driven Framework for Risk Assessment")).toBeInTheDocument();
});

test("the sidebar can be hidden to icons and shown again", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/dashboard");
  await userEvent.click(await screen.findByRole("button", { name: "Hide menu" }));
  expect(document.querySelector(".shell")).toHaveClass("shell-rail");
  expect(localStorage.getItem("cx-sidebar")).toBe("hidden");
  await userEvent.click(screen.getByRole("button", { name: "Show menu" }));
  expect(document.querySelector(".shell")).not.toHaveClass("shell-rail");
  // Links stay reachable while the sidebar is small.
  expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
});

test("a new page opens at the top, not where the last page was scrolled to", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "No assessments yet." }] });
  renderApp("/dashboard");
  const link = await screen.findByRole("link", { name: "Care Navigator" });
  document.documentElement.scrollTop = 500;
  await userEvent.click(link);
  expect(await screen.findByRole("heading", { name: "Care Navigator" })).toBeInTheDocument();
  expect(document.documentElement.scrollTop).toBe(0);
});
