import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "./api.js";
import { setLanguage } from "./i18n.jsx";
import { place } from "./tour.jsx";
import { ADMIN, RESULT, USER, mockApi, renderApp } from "./test/helpers.jsx";

const TITLES = ["Welcome to CardioXplain", "Start with an assessment", "Understand your results", "Explore different habits",
  "Turn insights into action", "Ask health-related questions"];
const PAST = [{ prediction_id: 7, prediction_date: "2026-12-23T09:00:00", risk_percent: 41, risk_score: 0.4123, risk_category: "Moderate" }];

function app(path, { user = USER, predictions = [] } = {}) {
  setToken("t1");
  const calls = mockApi({ "GET /auth/me": [200, { user }], "GET /history": [200, { predictions }], "GET /history/7": [200, RESULT],
    "GET /action-plan": [404, { error: "No plan." }], "POST /auth/logout": [200, {}], "GET /admin/metrics": [500, { error: "x" }], "GET /simulation": [404, { error: "No assessment." }] });
  renderApp(path);
  return calls;
}
const card = (title) => screen.findByRole("dialog", { name: title });
const click = async (name) => userEvent.click(await screen.findByRole("button", { name }));

afterEach(() => { act(() => setLanguage("en")); localStorage.clear(); });

test("a new user can start the tour beside the main button, and it never opens by itself", async () => {
  const calls = app("/dashboard");
  const start = await screen.findByRole("button", { name: "Take a Quick Tour" });
  expect(screen.getByRole("link", { name: "Start My First Assessment" })).toHaveClass("btn-primary");
  expect(start).toHaveClass("btn-light");
  expect(screen.queryByRole("dialog")).toBeNull();
  const before = calls.mock.calls.length;
  await userEvent.click(start);
  for (const [i, title] of TITLES.entries()) {
    const dialog = await card(title);
    expect(within(dialog).getByText(`${i + 1} of 6`)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Back" }) === null).toBe(i === 0);
    expect(within(dialog).queryByRole("button", { name: "Skip Tour" }) === null).toBe(i === 5);
    await userEvent.click(within(dialog).getByRole("button", { name: i === 5 ? "Finish" : "Next" }));
  }
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(start).toHaveFocus();
  expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  expect(calls.mock.calls.length).toBe(before); // no request, so no form, AI or health data
});

test("skip and Escape close it at every step and the page behind works again", async () => {
  app("/dashboard");
  const start = await screen.findByRole("button", { name: "Take a Quick Tour" });
  for (let i = 0; i < 6; i += 1) {
    for (const leave of i < 5 ? ["skip", "escape"] : ["escape"]) {
      await userEvent.click(start);
      await card(TITLES[0]);
      expect([...document.body.children].filter((el) => el.inert).length).toBeGreaterThan(0);
      if (i) await userEvent.keyboard("{ArrowRight}".repeat(i));
      await card(TITLES[i]);
      if (leave === "skip") await click("Skip Tour");
      else await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect([...document.body.children].some((el) => el.inert)).toBe(false);
      expect(start).toHaveFocus();
    }
  }
});

test("keyboard: arrows move, Tab stays in the card, and focus is never lost", async () => {
  app("/dashboard");
  await click("Take a Quick Tour");
  await card(TITLES[0]);
  const next = screen.getByRole("button", { name: "Next" });
  expect(next).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}"); // nothing before the first step
  await card(TITLES[0]);
  await userEvent.keyboard("{Enter}");
  await card(TITLES[1]);
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Skip Tour" })).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(next).toHaveFocus();
  await click("Back");
  await card(TITLES[0]);
  expect(next).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}".repeat(9)); // the last step stays open
  await card(TITLES[5]);
});

test("people with results replay it from the sidebar with their own wording", async () => {
  app("/history", { predictions: PAST });
  await click("Quick Tour");
  const dialog = await card(TITLES[0]);
  expect(screen.getByRole("heading", { name: "Dashboard", hidden: true })).toBeInTheDocument();
  expect(within(dialog).getByText(/Your latest result and today's tasks/)).toBeInTheDocument();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(within(await card(TITLES[3])).queryByText(/After your first assessment/)).toBeNull();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Quick Tour" })).toHaveFocus();
});

test("a half-filled form is not lost without asking", async () => {
  app("/assessment");
  await userEvent.type(await screen.findByLabelText(/^Age/), "54");
  await click("Quick Tour");
  await card("Leave this page for the tour?");
  await click("Stay Here");
  expect(screen.getByLabelText(/^Age/)).toHaveValue(54);
  await click("Quick Tour");
  await click("Go to Dashboard");
  await card(TITLES[0]);
});

test("from the Privacy Notice it opens on the dashboard", async () => {
  app("/privacy");
  await click("Quick Tour");
  await card(TITLES[0]);
});

test("administrators and people who have not accepted the notice never get it", async () => {
  app("/dashboard", { user: { ...USER, privacy_accepted: false } });
  await screen.findByRole("button", { name: "Sign Out" });
  expect(screen.queryByRole("button", { name: /Quick Tour/ })).toBeNull();
  document.body.innerHTML = "";
  app("/admin", { user: ADMIN });
  await screen.findByRole("button", { name: "Sign Out" });
  expect(screen.queryByRole("button", { name: /Quick Tour/ })).toBeNull();
});

test("signing out or another account in another tab closes it", async () => {
  app("/dashboard");
  await click("Take a Quick Tour");
  await card(TITLES[0]);
  mockApi({ "GET /auth/me": [200, { user: { ...USER, user_id: 9, full_name: "Siti Aminah" } }], "GET /history": [200, { predictions: [] }] });
  act(() => { window.dispatchEvent(new Event("auth:changed")); });
  await screen.findByText("Siti Aminah");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await click("Take a Quick Tour");
  await card(TITLES[0]);
  act(() => { window.dispatchEvent(new Event("auth:logout")); });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect([...document.body.children].some((el) => el.inert)).toBe(false);
});

test("a missing menu item leaves the card in the middle, still usable", async () => {
  app("/dashboard");
  await screen.findByRole("button", { name: "Take a Quick Tour" });
  document.querySelector('.mainnav a[href="/assessment"]').removeAttribute("href");
  await click("Take a Quick Tour");
  await userEvent.keyboard("{ArrowRight}");
  await card(TITLES[1]);
  expect(document.querySelector(".tour")).toHaveClass("tour-plain");
  await click("Next");
  await card(TITLES[2]);
});

test("the tour is in Malay too", async () => {
  act(() => setLanguage("ms"));
  app("/dashboard");
  await click("Lihat Panduan Ringkas");
  const dialog = await card("Selamat datang ke CardioXplain");
  expect(within(dialog).getByText("1 daripada 6")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Langkau Panduan" })).toBeInTheDocument();
});

test("the card stays inside the window", () => {
  const size = { width: 348, height: 300 };
  const item = { left: 16, top: 340, width: 216, height: 44 };
  expect(place(item, size, { width: 1440, height: 900 })).toEqual({ left: 248, top: 212 });
  expect(place({ ...item, top: 560 }, size, { width: 1280, height: 620 }).top).toBe(308); // moved up
  expect(place({ ...item, top: 20 }, size, { width: 1280, height: 620 }).top).toBe(12);
  expect(place({ left: 20, top: 770, width: 55, height: 52 }, size, { width: 390, height: 844 })).toEqual({ left: 12, top: 454 }); // phone: above
  expect(place(null, size, { width: 1000, height: 700 })).toEqual({ left: 326, top: 200 });
});
