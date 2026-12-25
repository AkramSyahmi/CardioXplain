import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clearToken, setToken } from "../api.js";
import { ADMIN, USER, mockApi, renderApp } from "../test/helpers.jsx";

beforeEach(() => clearToken());

async function signIn(email = "ali@mail.com", password = "Passw0rd!") {
  await userEvent.type(screen.getByLabelText("Email address"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

test("sign in shows the API message on wrong password", async () => {
  mockApi({ "POST /auth/login": [401, { error: "Invalid email or password" }] });
  renderApp("/login");
  await signIn("ali@mail.com", "wrong");
  expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
});

test("sign in sends general user to dashboard", async () => {
  mockApi({ "POST /auth/login": [200, { token: "t1", user: USER }] });
  renderApp("/login");
  await signIn();
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  expect(screen.getByText(/Ali Ahmad/)).toBeInTheDocument();
});

test("sign in sends admin to admin page", async () => {
  mockApi({ "POST /auth/login": [200, { token: "t2", user: ADMIN }] });
  renderApp("/login");
  await signIn("admin@cardioxplain.com");
  expect(await screen.findByRole("heading", { name: "Model Performance" })).toBeInTheDocument();
});

test("create account checks confirm password locally", async () => {
  const api = mockApi({});
  renderApp("/login");
  await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
  await userEvent.type(screen.getByLabelText("Full name"), "Ali Ahmad");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
  await userEvent.type(screen.getByLabelText("Password"), "Passw0rd!");
  await userEvent.type(screen.getByLabelText("Confirm password"), "Different1");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
  expect(api).not.toHaveBeenCalled();
});

test("create account shows field errors from the API, then success switches to sign in", async () => {
  const rule = "Password must contain at least 8 characters including uppercase, lowercase, and a number.";
  let attempt = 0;
  mockApi({
    "POST /auth/register": () => (attempt++ === 0
      ? [400, { error: "Please correct the highlighted fields.", fields: { password: rule } }]
      : [201, { message: "Registration successful. Please log in." }]),
  });
  renderApp("/login");
  await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
  await userEvent.type(screen.getByLabelText("Full name"), "Ali Ahmad");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
  await userEvent.type(screen.getByLabelText("Password"), "weakpass");
  await userEvent.type(screen.getByLabelText("Confirm password"), "weakpass");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  expect(await screen.findByText(rule)).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(rule); // the error replaces the hint
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  expect(await screen.findByText("Registration successful. Please log in.")).toBeInTheDocument();
  expect(screen.queryByLabelText("Confirm password")).not.toBeInTheDocument();
});

test("protected route sends logged-out user to login", async () => {
  mockApi({});
  renderApp("/history");
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
});

test("general user cannot open admin page", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/admin/users");
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
});

test("saved login is restored on page load", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/");
  expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
});

test("logout event sends user to login", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/dashboard");
  await screen.findByRole("heading", { name: "Dashboard" });
  window.dispatchEvent(new Event("auth:logout"));
  // The server does not say why (expired, new password, deactivated), so the message must not guess.
  const message = await screen.findByText("You have been signed out. Please sign in again to continue.");
  expect(message).toHaveClass("login-info");
});

test("sign out returns to login and forgets the token", async () => {
  setToken("t1");
  mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/dashboard");
  await userEvent.click(await screen.findByRole("button", { name: "Sign Out" }));
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  expect(localStorage.getItem("cardioxplain_token")).toBeNull();
});

test("wrong password does not also say you have been signed out", async () => {
  mockApi({ "POST /auth/login": [401, { error: "Invalid email or password" }] });
  renderApp("/login");
  await signIn("ali@mail.com", "wrong");
  await screen.findByText("Invalid email or password");
  expect(screen.queryByText(/You have been signed out/)).not.toBeInTheDocument();
});

test("refresh while the backend is down keeps the saved login and says why", async () => {
  setToken("t1");
  globalThis.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.reject(new SyntaxError()) }));
  renderApp("/dashboard");
  expect(await screen.findByText("Cannot reach the server. Please check that the backend is running.")).toHaveClass("login-error");
  expect(localStorage.getItem("cardioxplain_token")).toBe("t1");
});

test("the tabs switch between sign in and create account, by mouse and arrow keys", async () => {
  mockApi({});
  renderApp("/login");
  await userEvent.click(await screen.findByRole("tab", { name: "Create account" }));
  expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
  expect(screen.getByRole("tabpanel", { name: "Create account" })).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(/At least 8 characters/);
  await userEvent.keyboard("{ArrowLeft}");
  expect(screen.getByRole("tab", { name: "Sign in" })).toHaveFocus();
  expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Confirm password")).not.toBeInTheDocument();
});

test("show password keeps what was typed, does not send the form, and hides again on the other tab", async () => {
  const api = mockApi({});
  renderApp("/login");
  const box = await screen.findByLabelText("Password");
  expect(box).toHaveAttribute("type", "password");
  await userEvent.type(box, "Passw0rd!");
  await userEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  expect(screen.getByLabelText("Password")).toHaveValue("Passw0rd!");
  expect(api).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  expect(screen.getByRole("button", { name: "Show confirm password" })).toBeInTheDocument();
});

test("while signing in, the button says so and cannot be pressed twice", async () => {
  let reply;
  globalThis.fetch = vi.fn(() => new Promise((resolve) => { reply = resolve; }));
  renderApp("/login");
  await signIn();
  const button = screen.getByRole("button", { name: "Signing in..." });
  expect(button).toBeDisabled();
  await userEvent.type(screen.getByLabelText("Password"), "{Enter}");
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  reply({ ok: false, status: 401, json: () => Promise.resolve({ error: "Invalid email or password" }) });
  expect(await screen.findByRole("button", { name: "Sign in" })).toBeEnabled();
  expect(screen.getByRole("alert")).toHaveClass("login-error");
  expect(screen.getByLabelText("Email address")).toHaveValue("ali@mail.com");
});

test("a field error is linked to its field", async () => {
  mockApi({ "POST /auth/register": [400, { error: "Please correct the highlighted fields.", fields: { email: "Please enter a valid email address." } }] });
  renderApp("/login");
  await userEvent.click(await screen.findByRole("tab", { name: "Create account" }));
  await userEvent.type(screen.getByLabelText("Full name"), "Ali Ahmad");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail");
  await userEvent.type(screen.getByLabelText("Password"), "Passw0rd!");
  await userEvent.type(screen.getByLabelText("Confirm password"), "Passw0rd!");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Create my account" }));
  expect(await screen.findByText("Please enter a valid email address.")).toBeInTheDocument();
  expect(screen.getByLabelText("Email address")).toBeInvalid();
  expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription("Please enter a valid email address.");
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(/At least 8 characters/);
});

test("the brand panel has the logo and the tagline", () => {
  mockApi({});
  renderApp("/login");
  expect(screen.getByRole("img", { name: "CardioXplain" })).toBeInTheDocument();
  expect(screen.getByText("XAI-Driven Framework for Risk Assessment")).toBeInTheDocument();
});

test("on desktop, switching glides once and keeps the typed email", async () => {
  vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("no-preference"), addEventListener() {}, removeEventListener() {} }));
  document.startViewTransition = vi.fn((update) => { update(); return { ready: Promise.reject(new Error("overtaken")) }; });
  try {
    mockApi({});
    renderApp("/login");
    await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
    await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue("ali@mail.com");
    await userEvent.click(screen.getByRole("tab", { name: "Create account" })); // already there: nothing to glide
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
  } finally {
    delete document.startViewTransition;
    vi.unstubAllGlobals();
  }
});
