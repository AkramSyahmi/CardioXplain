// Privacy notice, consent and sign-out (docs/security-audit.md, CHANGES.md #105).
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "./api.js";
import { setLanguage } from "./i18n.jsx";
import { USER, mockApi, renderApp } from "./test/helpers.jsx";

afterEach(() => { act(() => setLanguage("en")); localStorage.clear(); });

test("anyone can read the privacy notice in both languages", async () => {
  mockApi({});
  renderApp("/privacy");
  expect(screen.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeInTheDocument();
  expect(screen.getByText("DeepSeek, an AI company in China").tagName).toBe("B");
  act(() => setLanguage("ms"));
  expect(screen.getByRole("heading", { level: 1, name: "Notis Privasi" })).toBeInTheDocument();
  expect(screen.getByText("DeepSeek, sebuah syarikat AI di China").tagName).toBe("B");
});

test("a signed-in person finds the notice in the footer and keeps the menu", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }] });
  renderApp("/history");
  await userEvent.click(await screen.findByRole("link", { name: "Privacy Notice" }));
  expect(screen.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
});

test("an account needs the privacy box, which starts empty", async () => {
  const api = mockApi({ "POST /auth/register": [201, { message: "Registration successful. Please log in." }] });
  renderApp("/login");
  await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
  await userEvent.type(screen.getByLabelText("Full name"), "Ali Ahmad");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
  await userEvent.type(screen.getByLabelText("Password"), "Passw0rd!");
  await userEvent.type(screen.getByLabelText("Confirm password"), "Passw0rd!");
  const box = screen.getByRole("checkbox", { name: /I have read the Privacy Notice/ });
  expect(box).not.toBeChecked();
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  expect(api).not.toHaveBeenCalled();
  await userEvent.click(box);
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  await waitFor(() => expect(JSON.parse(api.mock.calls[0][1].body).privacy_accepted).toBe(true));
});

test("signing out also ends the session on the server, and works when it cannot be reached", async () => {
  setToken("t1");
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }],
    "POST /auth/logout": () => { throw new TypeError("offline"); } });
  renderApp("/history");
  await userEvent.click(await screen.findByRole("button", { name: "Sign Out" }));
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  expect(localStorage.getItem("cardioxplain_token")).toBeNull();
  const call = api.mock.calls.find(([url]) => url === "/api/auth/logout");
  expect(call[1].headers.Authorization).toBe("Bearer t1");
  expect(screen.queryByText(/Cannot reach the server/)).not.toBeInTheDocument();
});

test("too many sign-in attempts are explained in the chosen language", async () => {
  mockApi({ "POST /auth/login": [429, { error: "Too many attempts. Please wait 15 minutes and try again." }] });
  renderApp("/login");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
  await userEvent.type(screen.getByLabelText("Password"), "Passw0rd!{Enter}");
  expect(await screen.findByText("Too many attempts. Please wait 15 minutes and try again.")).toBeInTheDocument();
  act(() => setLanguage("ms"));
  expect(screen.getByText("Terlalu banyak cubaan. Sila tunggu 15 minit dan cuba lagi.")).toBeInTheDocument();
});

test("an old health plan cannot load an image or link chosen by the AI", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }],
    "GET /action-plan": [200, { disclaimer: "D", plan: { calendar: null, generated_at: "2026-11-16T09:00:00", prediction_id: 7,
      plan_text: "Walk daily ![x](https://evil.example/a.png) and [read this](https://evil.example)" } }] });
  const { container } = renderApp("/plan");
  expect(await screen.findByText(/Walk daily/)).toHaveTextContent("read this");
  expect(container.querySelector('[src*="evil"], [href*="evil"]')).toBeNull();
});
