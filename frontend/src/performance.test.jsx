// Performance rules (docs/performance-audit.md, CHANGES.md #104).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "./api.js";
import { RESULT, USER, mockApi, renderApp } from "./test/helpers.jsx";
import { translateSaved } from "./usePlanTranslation.js";

const drawn = vi.hoisted(() => vi.fn());
vi.mock("react-markdown", () => ({ default: ({ children }) => { drawn(children); return <p>{children}</p>; } }));

beforeEach(() => { setToken("one"); drawn.mockClear(); });
afterEach(() => localStorage.clear());

test("a translation that is still running is never shared with another account", async () => {
  const api = mockApi({ "POST /action-plan/translate": [200, { plan: {} }] });
  const ali = translateSaved("/action-plan/translate", { week: 1 });
  expect(translateSaved("/action-plan/translate", { week: 1 })).toBe(ali);
  setToken("two");
  const siti = translateSaved("/action-plan/translate", { week: 1 });
  expect(siti).not.toBe(ali);
  await Promise.all([ali, siti]);
  expect(api.mock.calls.map(([, options]) => options.headers.Authorization)).toEqual(["Bearer one", "Bearer two"]);
});

test("typing a question does not draw the earlier answers again", async () => {
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }],
    "POST /navigator": [200, { reply: "Eat less salt.", disclaimer: "D." }] });
  renderApp("/navigator");
  const box = await screen.findByLabelText("Your question");
  await userEvent.type(box, "Salt?{Enter}");
  expect(await screen.findByText("Eat less salt.")).toBeInTheDocument();
  await waitFor(() => expect(box).toBeEnabled());
  drawn.mockClear();
  await userEvent.type(box, "And sugar?");
  expect(drawn).not.toHaveBeenCalled();
});

test("a new result is shown without asking for it again", async () => {
  const api = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history": [200, { predictions: [] }],
    "POST /predict": [201, { ...RESULT, prediction_date: "2026-12-25T10:00:00" }] });
  renderApp("/assessment");
  await screen.findByRole("button", { name: "Predict Risk" });
  const typed = { "Age (years)": "50", "Height (cm)": "170", "Weight (kg)": "80", "Systolic blood pressure (mmHg)": "140",
    "Diastolic blood pressure (mmHg)": "90", "Cigarettes per day": "0", "Alcoholic drinks per week": "0",
    "Moderate exercise (minutes per week)": "200" };
  for (const [label, value] of Object.entries(typed)) await userEvent.type(screen.getByLabelText(label), value);
  await userEvent.selectOptions(screen.getByLabelText("Gender"), "male");
  await userEvent.selectOptions(screen.getByLabelText("Cholesterol level"), "2");
  await userEvent.selectOptions(screen.getByLabelText("Glucose level"), "1");
  await userEvent.click(screen.getByRole("button", { name: "Predict Risk" }));
  expect(await screen.findByText("41%")).toBeInTheDocument();
  expect(screen.getByText(/25 Dec 2026/)).toBeInTheDocument();
  expect(api.mock.calls.some(([url]) => url === "/api/history/7")).toBe(false);
});
