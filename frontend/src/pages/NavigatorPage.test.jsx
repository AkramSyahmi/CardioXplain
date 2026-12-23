import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { RESULT, USER, mockApi, renderApp } from "../test/helpers.jsx";

const UNAVAILABLE = "The Care Navigator is currently unavailable. Please try again later.";

beforeEach(() => setToken("t1"));

function sentBodies(api) {
  return api.mock.calls.filter(([url]) => url === "/api/navigator").map(([, o]) => JSON.parse(o.body));
}

async function ask(text) {
  await userEvent.type(screen.getByLabelText("Your question"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
}

test("navigator sends question with history", async () => {
  let n = 0;
  const api = mockApi({
    "GET /auth/me": [200, { user: USER }],
    "POST /navigator": () => [200, { reply: `Answer ${++n}`, disclaimer: RESULT.disclaimer }],
  });
  renderApp("/navigator");
  expect(await screen.findByText(/I'm your CardioXplain Care Navigator/)).toBeInTheDocument();
  await ask("What is BMI?");
  expect(await screen.findByText("Answer 1")).toBeInTheDocument();
  await ask("Is mine high?");
  expect(await screen.findByText("Answer 2")).toBeInTheDocument();
  const [first, second] = sentBodies(api);
  expect(first).toEqual({ message: "What is BMI?", history: [] });
  expect(second).toEqual({ message: "Is mine high?", history: [
    { role: "user", content: "What is BMI?" }, { role: "assistant", content: "Answer 1" }] });
  expect(screen.getByLabelText("Your question")).toHaveValue("");
});

test("suggested question is sent on click", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "POST /navigator": [200, { reply: "Sure.", disclaimer: "" }] });
  renderApp("/navigator");
  const suggestions = await screen.findByRole("list", { name: "Suggested questions" });
  expect(within(suggestions).getAllByRole("button")).toHaveLength(6);
  await userEvent.click(within(suggestions).getByRole("button", { name: "How do I lower my blood pressure?" }));
  expect(await screen.findByText("Sure.")).toBeInTheDocument();
  expect(sentBodies(api)[0].message).toBe("How do I lower my blood pressure?");
});

test("send disabled while waiting", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }] });
  const real = api.getMockImplementation();
  api.mockImplementation((url, o) => (url === "/api/navigator" ? new Promise(() => {}) : real(url, o)));
  renderApp("/navigator");
  await screen.findByLabelText("Your question");
  await ask("Hello");
  expect(screen.getByText("Preparing an answer...")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
});

test("empty question is not sent", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }] });
  renderApp("/navigator");
  await userEvent.click(await screen.findByRole("button", { name: "Send" }));
  expect(sentBodies(api)).toHaveLength(0);
});

test("navigator shows unavailable message and keeps the question", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "POST /navigator": [503, { error: UNAVAILABLE }] });
  renderApp("/navigator");
  await screen.findByLabelText("Your question");
  await ask("What is cholesterol?");
  expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
  expect(within(screen.getByRole("log")).getByText("What is cholesterol?")).toBeInTheDocument();
  expect(screen.getByLabelText("Your question")).toHaveValue("What is cholesterol?"); // ready to send again
  expect(screen.getByText(/Educational only/)).toBeInTheDocument();
});

test("a question that failed is not repeated in the history", async () => {
  let n = 0;
  const api = mockApi({
    "GET /auth/me": [200, { user: USER }],
    "POST /navigator": () => (++n === 1 ? [503, { error: UNAVAILABLE }] : [200, { reply: "Now it works", disclaimer: "" }]),
  });
  renderApp("/navigator");
  await screen.findByLabelText("Your question");
  await ask("What is BMI?");
  await screen.findByText(UNAVAILABLE);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByText("Now it works")).toBeInTheDocument();
  expect(sentBodies(api)[1]).toEqual({ message: "What is BMI?", history: [] });
});

test("Enter sends and Shift+Enter starts a new line", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "POST /navigator": [200, { reply: "Sure.", disclaimer: "" }] });
  renderApp("/navigator");
  await userEvent.type(await screen.findByLabelText("Your question"), "Line one{Shift>}{Enter}{/Shift}Line two{Enter}");
  expect(await screen.findByText("Sure.")).toBeInTheDocument();
  expect(sentBodies(api)).toEqual([{ message: "Line one\nLine two", history: [] }]);
});

test("the page says which result the assistant uses", async () => {
  const latest = { prediction_id: 7, prediction_date: "2026-11-17T09:00:00", risk_category: "Moderate" };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [latest] }] });
  renderApp("/navigator");
  expect(await screen.findByText("Using your latest result, 17 Nov 2026")).toBeInTheDocument();
  expect(screen.getByText(/your exact score, older results/)).toBeInTheDocument();
  expect(screen.getByText(/in Malaysia, or your local emergency number/)).toBeInTheDocument();
});

test("without a result only general questions are suggested", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "none" }] });
  renderApp("/navigator");
  expect(await screen.findByRole("link", { name: "Start an assessment" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /my result|my doctor/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/Using your latest result/)).not.toBeInTheDocument();
});

test("a heading in a reply is shown as bold text, and links and HTML are not", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }],
    "POST /navigator": [200, { reply: "## Salt\n\nEat less. [site](http://x.test) <img src=x>", disclaimer: "" }] });
  renderApp("/navigator");
  await screen.findByLabelText("Your question");
  await ask("Salt?");
  expect((await screen.findByText("Salt")).tagName).toBe("STRONG");
  expect(screen.queryByRole("link", { name: "site" })).not.toBeInTheDocument();
  expect(document.querySelector(".msg img")).toBeNull();
});
