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

describe("desktop", () => {
  test("the browser tab names the page", async () => {
    setToken("t1");
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }] });
    renderApp("/navigator");
    await screen.findByRole("heading", { level: 1, name: "Care Navigator" });
    expect(document.title).toBe("Care Navigator | CardioXplain");
  });

  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("scrollBy", () => {});
    vi.stubGlobal("scrollTo", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  test("welcome cards become a conversation, and the warnings and limits stay", async () => {
    const latest = { prediction_id: 7, prediction_date: "2026-11-17T09:00:00", risk_category: "Moderate" };
    const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [latest] }],
      "POST /navigator": [200, { reply: "**Less salt** helps.", disclaimer: "" }] });
    renderApp("/navigator");
    expect(await screen.findByRole("heading", { name: "Care Navigator", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "How can I help you today?" })).toBeInTheDocument();
    const ideas = screen.getByRole("list", { name: "Suggested questions" });
    expect(within(ideas).getAllByRole("button")).toHaveLength(6);
    await userEvent.click(within(ideas).getByRole("button", { name: "How do I lower my blood pressure?" }));
    expect(await screen.findByText("Less salt")).toBeInTheDocument();
    expect(sentBodies(api)).toEqual([{ message: "How do I lower my blood pressure?", history: [] }]);
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "How can I help you today?" })).not.toBeInTheDocument();
    // The question just asked is no longer suggested.
    expect(within(screen.getByRole("list", { name: "Suggested questions" })).getAllByRole("button")).toHaveLength(5);
    expect(screen.getByText(/Do not wait for an answer here/)).toBeInTheDocument();
    expect(screen.getByText(/Educational only, not medical advice/)).toBeInTheDocument();
    expect(screen.getByText(/AI answers can be wrong/)).toBeInTheDocument();
    expect(screen.getByText(/your exact score, older results/)).toBeInTheDocument();
    expect(screen.getByText(/this chat clears when you leave/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Privacy and limits" })).toHaveAttribute("popovertarget", "nav-facts");
  });

  test("while waiting nothing else can be sent, and a failed question goes back into the box", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }] });
    const real = api.getMockImplementation();
    let finish;
    api.mockImplementation((url, o) => (url === "/api/navigator" ? new Promise((done) => { finish = done; }) : real(url, o)));
    renderApp("/navigator");
    await screen.findByLabelText("Your question");
    await ask("What is cholesterol?");
    expect(screen.getByText("Preparing an answer...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.queryByRole("list", { name: "Suggested questions" })).not.toBeInTheDocument();
    finish(new Response(JSON.stringify({ error: UNAVAILABLE }), { status: 503 }));
    expect(await screen.findByRole("alert")).toHaveTextContent(UNAVAILABLE);
    expect(screen.getByLabelText("Your question")).toHaveValue("What is cholesterol?");
    expect(screen.queryByRole("list", { name: "Suggested questions" })).not.toBeInTheDocument(); // only under an answer
  });

  test("New Conversation empties the chat and drops an answer that comes too late", async () => {
    const api = mockApi({ "GET /auth/me": [200, { user: USER }] });
    const real = api.getMockImplementation();
    const waiting = [];
    api.mockImplementation((url, o) => (url === "/api/navigator" ? new Promise((done) => { waiting.push(done); }) : real(url, o)));
    const reply = (text) => new Response(JSON.stringify({ reply: text, disclaimer: "" }), { status: 200 });
    renderApp("/navigator");
    await screen.findByLabelText("Your question");
    expect(screen.queryByRole("button", { name: "New Conversation" })).not.toBeInTheDocument();
    await ask("Old question");
    await userEvent.click(screen.getByRole("button", { name: "New Conversation" }));
    expect(screen.getByRole("heading", { name: "How can I help you today?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveFocus();
    await ask("New question");
    waiting[0](reply("Late answer"));
    waiting[1](reply("Right answer"));
    expect(await screen.findByText("Right answer")).toBeInTheDocument();
    expect(screen.queryByText("Late answer")).not.toBeInTheDocument();
    expect(screen.queryByText("Old question")).not.toBeInTheDocument();
    expect(sentBodies(api).at(-1)).toEqual({ message: "New question", history: [] }); // nothing of the old chat is sent
  });

  test("without a result it says so in the welcome text", async () => {
    mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [], message: "none" }] });
    renderApp("/navigator");
    expect(await screen.findByText(/heart health and risk factors\. You have no result yet/)).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Suggested questions" })).getAllByRole("button")).toHaveLength(4);
  });
});
