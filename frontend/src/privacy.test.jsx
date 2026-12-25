// Privacy notice, consent and sign-out (docs/security-audit.md, CHANGES.md #105).
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "./api.js";
import { setLanguage } from "./i18n.jsx";
import { ADMIN, USER, mockApi, renderApp } from "./test/helpers.jsx";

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
  await waitFor(() => expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({ privacy_accepted: true, privacy_version: "2026-12-25" }));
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

describe("an account without a recorded yes", () => {
  const OLD = { ...USER, privacy_accepted: false };
  const consentRoutes = (reply) => ({ "GET /auth/me": [200, { user: OLD }], "GET /history": [200, { predictions: [] }],
    "POST /auth/privacy-consent": reply, "POST /auth/logout": [200, {}] });
  const paths = (api) => api.mock.calls.map(([url]) => url.replace("/api", ""));

  test.each(["/dashboard", "/assessment", "/result/7", "/simulator", "/history", "/plan", "/navigator"])("%s shows the notice and asks the server for nothing else", async (path) => {
    setToken("t1");
    const api = mockApi(consentRoutes([200, { user: USER }]));
    renderApp(path);
    expect(await screen.findByRole("button", { name: "Accept and Continue" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeInTheDocument();
    expect(paths(api)).toEqual(["/auth/me"]);
  });

  test("accepting needs the box, sends the version that was shown and opens the wanted page", async () => {
    setToken("t1");
    const api = mockApi(consentRoutes([200, { user: USER }]));
    renderApp("/assessment");
    const button = await screen.findByRole("button", { name: "Accept and Continue" });
    const box = screen.getByRole("checkbox", { name: /I have read this Privacy Notice/ });
    expect(box).not.toBeChecked();
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(paths(api)).not.toContain("/auth/privacy-consent");
    await userEvent.click(box);
    await userEvent.click(button);
    expect(await screen.findByRole("heading", { level: 1, name: "New Assessment" })).toBeInTheDocument();
    const call = api.mock.calls.find(([url]) => url === "/api/auth/privacy-consent");
    expect(JSON.parse(call[1].body)).toEqual({ privacy_accepted: true, privacy_version: "2026-12-25" });
    expect(document.getElementById("main")).toHaveFocus();
  });

  test("a failed save is explained in Malay and can be tried again", async () => {
    act(() => setLanguage("ms"));
    setToken("t1");
    mockApi(consentRoutes([409, { error: "The Privacy Notice has changed. Please reload the page and read it again." }]));
    renderApp("/plan");
    await userEvent.click(await screen.findByRole("checkbox", { name: /Saya telah membaca Notis Privasi ini/ }));
    await userEvent.click(screen.getByRole("button", { name: "Terima dan Teruskan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Notis Privasi telah berubah.");
    expect(screen.getByRole("button", { name: "Terima dan Teruskan" })).toBeEnabled();
  });

  test("declining signs out without recording a yes", async () => {
    setToken("t1");
    const api = mockApi(consentRoutes([200, { user: USER }]));
    renderApp("/privacy");
    await userEvent.click(await screen.findByRole("button", { name: "Decline and Sign Out" }));
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(localStorage.getItem("cardioxplain_token")).toBeNull();
    expect(paths(api)).toContain("/auth/logout");
    expect(paths(api)).not.toContain("/auth/privacy-consent");
  });

  test("signing out still works", async () => {
    setToken("t1");
    mockApi(consentRoutes([200, { user: USER }]));
    renderApp("/dashboard");
    await userEvent.click(await screen.findByRole("button", { name: "Sign Out" }));
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  test("a refusal from the server brings the notice, for example when the notice changed", async () => {
    setToken("t1");
    let user = USER;
    mockApi({ "GET /auth/me": () => [200, { user }], "GET /history": [200, { predictions: [] }],
      "POST /navigator": () => { user = OLD; return [403, { error: "Please read and accept the Privacy Notice." }]; } });
    renderApp("/navigator");
    await userEvent.type(await screen.findByLabelText("Your question"), "What is CVD?{Enter}");
    expect(await screen.findByRole("button", { name: "Accept and Continue" })).toBeInTheDocument();
  });
});

test("someone who accepted, an administrator and a visitor are not asked", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  setToken("t1");
  const { unmount } = renderApp("/privacy");
  await screen.findByRole("navigation", { name: "Main" });
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  unmount();
  mockApi({ "GET /auth/me": [200, { user: { ...ADMIN, privacy_accepted: false } }] });
  const second = renderApp("/privacy");
  await screen.findByRole("navigation", { name: "Main" });
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  second.unmount();
  localStorage.clear();
  renderApp("/privacy");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});
