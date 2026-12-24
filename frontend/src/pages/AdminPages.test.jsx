import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "../api.js";
import { ADMIN, mockApi, renderApp } from "../test/helpers.jsx";

const METRICS = {
  metrics: { test_rows: 13720, accuracy: 0.7336, precision: 0.759, recall: 0.6764, f1_score: 0.7153, auc: 0.8015,
    confusion_matrix: { true_negative: 5473, false_positive: 1458, false_negative: 2197, true_positive: 4592 },
    risk_categories: { Low: { people: 6143, actual_cvd_percent: 24.5 }, Moderate: { people: 3501, actual_cvd_percent: 54 },
      High: { people: 4076, actual_cvd_percent: 83.2 } } },
  training: { method: "RandomizedSearchCV, 40 combinations x 5-fold CV", best_params: { max_depth: 6, n_estimators: 351 },
    best_cv_auc_mean: 0.7978 },
};
const STATS = { total_users: 12, total_assessments: 30, risk_distribution: { Low: 10, Moderate: 15, High: 5 },
  llm_calls: { success: 40, failed: 3 } };
const LOGS = { logs: [{ log_id: 5, user_id: 3, action: "PREDICT", description: "prediction_id=9", timestamp: "2026-06-12T08:48:00" }] };
const USERS = { users: [
  { ...ADMIN, status: "active", created_at: "2026-06-01T10:00:00" },
  { user_id: 3, full_name: "Ali Ahmad", email: "ali@mail.com", role: "general_user", status: "active", created_at: "2026-06-02T10:00:00" },
] };

beforeEach(() => setToken("admin-token"));

function adminApi(extra) {
  return mockApi({ "GET /auth/me": [200, { user: ADMIN }], ...extra });
}

test("admin dashboard shows metrics, stats and logs", async () => {
  adminApi({ "GET /admin/metrics": [200, METRICS], "GET /admin/stats": [200, STATS], "GET /admin/logs?limit=50": [200, LOGS] });
  renderApp("/admin");
  expect(await screen.findByText("Accuracy: 73.4%")).toBeInTheDocument();
  expect(screen.getByText("AUC: 0.8015")).toBeInTheDocument();
  expect(screen.getByText("F1-score: 71.5%")).toBeInTheDocument();
  const matrix = screen.getByRole("table", { name: "Confusion matrix" });
  expect(within(matrix).getByText("5,473")).toBeInTheDocument();
  expect(within(matrix).getByText("4,592")).toBeInTheDocument();
  expect(await screen.findByText("Total assessments: 30")).toBeInTheDocument();
  expect(screen.getByText("Moderate risk: 15")).toBeInTheDocument();
  expect(screen.getByText("LLM calls: 40 successful, 3 failed")).toBeInTheDocument();
  const logs = await screen.findByRole("table", { name: "Activity log" });
  expect(within(logs).getByText("Risk assessment")).toBeInTheDocument();
  expect(within(logs).getByText("Assessment #9")).toBeInTheDocument();
  const check = screen.getByRole("table", { name: "Risk category check" });
  expect(within(check).getAllByRole("row").slice(1).map((row) => row.cells[0].textContent)).toEqual(["Low", "Moderate", "High"]);
});

test("admin dashboard shows metrics unavailable message", async () => {
  adminApi({ "GET /admin/metrics": [503, { error: "Model metrics are not available yet." }],
    "GET /admin/stats": [200, STATS], "GET /admin/logs?limit=50": [200, { logs: [] }] });
  renderApp("/admin");
  expect(await screen.findByText("Model metrics are not available yet.")).toBeInTheDocument();
  expect(await screen.findByText("Total users: 12")).toBeInTheDocument();
});

test("admin can create a user", async () => {
  const created = { user_id: 9, full_name: "New Admin", email: "new@mail.com", role: "admin", status: "active",
    created_at: "2026-06-13T10:00:00" };
  const api = adminApi({ "GET /admin/users": [200, USERS], "POST /admin/users": [201, { user: created }] });
  renderApp("/admin/users");
  await screen.findByText("ali@mail.com");
  await userEvent.click(screen.getByRole("button", { name: "Create User" }));
  const dialog = screen.getByRole("dialog", { name: "Create a user" });
  await userEvent.type(within(dialog).getByLabelText("Full name"), "New Admin");
  await userEvent.type(within(dialog).getByLabelText("Email"), "new@mail.com");
  await userEvent.selectOptions(within(dialog).getByLabelText("Role"), "admin");
  await userEvent.type(within(dialog).getByLabelText("Temporary password"), "TempPass1");
  await userEvent.click(within(dialog).getByRole("button", { name: "Save User" }));
  // Dialog closes, the page confirms, and the new user is in the right role group.
  expect(await screen.findByText("New Admin was created and added to Administrators.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(within(screen.getByRole("table", { name: "Administrators" })).getByText("new@mail.com")).toBeInTheDocument();
  const body = JSON.parse(api.mock.calls.find(([, o]) => o.method === "POST")[1].body);
  expect(body).toEqual({ full_name: "New Admin", email: "new@mail.com", role: "admin", password: "TempPass1" });
});

test("admin sees error when deactivating self", async () => {
  adminApi({ "GET /admin/users": [200, USERS],
    "PATCH /admin/users/2": [400, { error: "You cannot deactivate your own administrator account." }] });
  renderApp("/admin/users");
  const row = (await screen.findByText("admin@cardioxplain.com")).closest("tr");
  await userEvent.click(within(row).getByRole("button", { name: "Deactivate" }));
  expect(await within(row).findByText("You cannot deactivate your own administrator account.")).toBeInTheDocument();
});

test("admin can change a role and deactivate a user", async () => {
  let ali = USERS.users[1]; // the server keeps earlier changes, like the real backend
  const api = adminApi({
    "GET /admin/users": [200, USERS],
    "PATCH /admin/users/3": (body) => {
      ali = { ...ali, ...body };
      return [200, { user: ali }];
    },
  });
  renderApp("/admin/users");
  let row = (await screen.findByText("ali@mail.com")).closest("tr");
  await userEvent.selectOptions(within(row).getByLabelText("Role for Ali Ahmad"), "admin");
  await userEvent.click(within(row).getByRole("button", { name: "Save Role" }));
  // The user moves to the Administrators group, and the page says so.
  expect(await screen.findByText("Ali Ahmad is now in Administrators.")).toBeInTheDocument();
  const admins = screen.getByRole("table", { name: "Administrators" });
  row = within(admins).getByText("ali@mail.com").closest("tr");
  await userEvent.click(within(row).getByRole("button", { name: "Deactivate" }));
  expect(await within(row).findByText("inactive")).toBeInTheDocument();
  expect(within(row).getByRole("button", { name: "Activate" })).toBeInTheDocument();
  const patches = api.mock.calls.filter(([, o]) => o.method === "PATCH").map(([, o]) => JSON.parse(o.body));
  expect(patches).toEqual([{ role: "admin" }, { status: "inactive" }]);
});

test("admin can reset a password", async () => {
  const api = adminApi({ "GET /admin/users": [200, USERS], "PATCH /admin/users/3": [200, { user: USERS.users[1] }] });
  renderApp("/admin/users");
  const row = (await screen.findByText("ali@mail.com")).closest("tr");
  await userEvent.type(within(row).getByLabelText("New password for Ali Ahmad"), "NewPass99");
  await userEvent.click(within(row).getByRole("button", { name: "Reset Password" }));
  expect(await within(row).findByText("Password reset.")).toBeInTheDocument();
  expect(JSON.parse(api.mock.calls.find(([, o]) => o.method === "PATCH")[1].body)).toEqual({ password: "NewPass99" });
});

test("activity log shows the latest 10 and can show all", async () => {
  const many = { logs: Array.from({ length: 25 }, (_, i) => ({ log_id: 100 - i, user_id: 3, action: `ACTION_${i}`,
    description: "", timestamp: "2026-06-12T08:48:00" })) };
  adminApi({ "GET /admin/metrics": [200, METRICS], "GET /admin/stats": [200, STATS], "GET /admin/logs?limit=50": [200, many] });
  renderApp("/admin");
  const logs = await screen.findByRole("table", { name: "Activity log" });
  expect(within(logs).getAllByRole("row")).toHaveLength(11); // header + 10
  await userEvent.click(screen.getByRole("button", { name: "Show All 25" }));
  expect(within(logs).getAllByRole("row")).toHaveLength(26);
});

test("password reset sits behind a Set New Password toggle in each row", async () => {
  adminApi({ "GET /admin/users": [200, USERS] });
  renderApp("/admin/users");
  const row = (await screen.findByText("ali@mail.com")).closest("tr");
  const toggle = within(row).getByText("Set New Password");
  expect(toggle.closest("details")).not.toHaveAttribute("open");
  await userEvent.click(toggle);
  expect(toggle.closest("details")).toHaveAttribute("open");
  expect(within(row).getByLabelText("New password for Ali Ahmad")).toBeInTheDocument();
});

test("users are grouped by role with a count for each group", async () => {
  adminApi({ "GET /admin/users": [200, USERS] });
  renderApp("/admin/users");
  const admins = await screen.findByRole("table", { name: "Administrators" });
  const general = screen.getByRole("table", { name: "General users" });
  expect(within(admins).getByText("admin@cardioxplain.com")).toBeInTheDocument();
  expect(within(general).getByText("ali@mail.com")).toBeInTheDocument();
  expect(within(general).queryByText("admin@cardioxplain.com")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: /Administrators/ })).toHaveTextContent("1");
});

test("a role with no users shows a short empty message", async () => {
  adminApi({ "GET /admin/users": [200, { users: [USERS.users[1]] }] });
  renderApp("/admin/users");
  expect(await screen.findByText("No administrators yet.")).toBeInTheDocument();
  expect(screen.queryByRole("table", { name: "Administrators" })).not.toBeInTheDocument();
});

test("a role the page does not know still gets its own group", async () => {
  const other = { ...USERS.users[1], user_id: 7, email: "c@mail.com", role: "clinician" };
  adminApi({ "GET /admin/users": [200, { users: [...USERS.users, other] }] });
  renderApp("/admin/users");
  const group = await screen.findByRole("table", { name: "clinician" });
  expect(within(group).getByText("c@mail.com")).toBeInTheDocument();
});

test("create user dialog shows field errors and can be cancelled", async () => {
  adminApi({ "GET /admin/users": [200, USERS],
    "POST /admin/users": [400, { error: "Please correct the highlighted fields.", fields: { email: "Please enter a valid email address." } }] });
  renderApp("/admin/users");
  const open = await screen.findByRole("button", { name: "Create User" });
  await userEvent.click(open);
  const dialog = screen.getByRole("dialog", { name: "Create a user" });
  expect(within(dialog).getByLabelText("Full name")).toHaveFocus();
  await userEvent.click(within(dialog).getByRole("button", { name: "Save User" }));
  expect(await within(dialog).findByText("Please enter a valid email address.")).toBeInTheDocument();
  expect(within(dialog).getByLabelText("Email")).toHaveAccessibleDescription("Please enter a valid email address.");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(open).toHaveFocus();
  await userEvent.click(open);
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

describe("Model Performance on desktop", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} })));
  afterEach(() => vi.unstubAllGlobals());
  const open = (stats = STATS, logs = LOGS) => {
    adminApi({ "GET /admin/metrics": [200, METRICS], "GET /admin/stats": [200, stats], "GET /admin/logs?limit=50": [200, logs] });
    renderApp("/admin");
  };

  test("every metric, matrix share, category bar and hyperparameter comes from the API", async () => {
    open();
    for (const text of ["AUC: 0.8015", "Accuracy: 73.4%", "Precision: 75.9%", "Recall: 67.6%", "F1-score: 71.5%"]) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
    const matrix = screen.getByRole("table", { name: "Confusion matrix" });
    expect(within(matrix).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(expect.arrayContaining([
      "5,473True negative79.0%", "1,458False positive21.0%", "2,197False negative32.4%", "4,592True positive67.6%"]));
    const check = screen.getByRole("table", { name: "Risk category check" });
    expect([...check.querySelectorAll(".bar i")].map((bar) => bar.style.width)).toEqual(["24.5%", "54%", "83.2%"]);
    const params = screen.getByText("Hyperparameters (2)").closest("details");
    expect(params).not.toHaveAttribute("open");
    await userEvent.click(within(params).getByText("Hyperparameters (2)"));
    expect(params).toHaveAttribute("open");
    expect(params).toHaveTextContent("max_depth6n_estimators351");
  });

  test("usage shows the counts, the ring and the LLM success rate", async () => {
    open();
    expect((await screen.findByText("Total users")).parentElement).toHaveTextContent("12");
    expect(document.querySelector(".donut-key")).toHaveTextContent("Low1033.3%Moderate1550.0%High516.7%");
    const parts = [...document.querySelectorAll(".donut circle:not(.donut-track)")];
    expect(parts.map((part) => Number(part.getAttribute("stroke-dashoffset")).toFixed(1))).toEqual(["0.0", "-33.3", "-83.3"]);
    expect(screen.getByText("93.0%")).toBeInTheDocument(); // 40 of 43
    expect(screen.getByText("Failed").parentElement).toHaveTextContent("Failed3");
    expect([...document.querySelectorAll(".bar.split i")].map((part) => part.style.flexGrow)).toEqual(["40", "3"]);
  });

  test("a new system shows zeros, and one failure never reads as 100%", async () => {
    open({ total_users: 1, total_assessments: 0, risk_distribution: { Low: 0, Moderate: 0, High: 0 }, llm_calls: { success: 0, failed: 0 } });
    expect(await screen.findByText("No LLM calls yet.")).toBeInTheDocument();
    expect(document.querySelectorAll(".donut circle:not(.donut-track)")).toHaveLength(0);
    expect(document.body).not.toHaveTextContent("NaN");
  });

  test("the success rate is rounded down", async () => {
    open({ ...STATS, llm_calls: { success: 9999, failed: 1 } });
    expect(await screen.findByText("99.9%")).toBeInTheDocument();
  });

  const many = (n) => ({ logs: Array.from({ length: n }, (_, i) => ({ log_id: 100 - i, user_id: i + 1, action: "LOGIN", description: "", timestamp: "2026-06-12T08:48:00" })) });
  const ids = () => [...document.querySelectorAll(".log-table tbody tr")].map((row) => Number(row.cells[2].textContent));

  test("activity is shown five at a time, in the API's order", async () => {
    open(STATS, many(12));
    const next = await screen.findByRole("button", { name: "Next page" });
    const previous = screen.getByRole("button", { name: "Previous page" });
    expect(document.querySelector(".log-table tbody tr").textContent).toMatch(/Signed in1—$/); // no description
    expect(ids()).toEqual([1, 2, 3, 4, 5]);
    expect(screen.getByText("1–5 of 12")).toBeInTheDocument();
    expect(previous).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(previous); // nothing before the first page
    expect(ids()).toEqual([1, 2, 3, 4, 5]);
    await userEvent.click(next);
    await userEvent.click(next);
    expect(ids()).toEqual([11, 12]);
    expect(screen.getByText("11–12 of 12")).toBeInTheDocument();
    expect(next).toHaveAttribute("aria-disabled", "true");
    expect(next).toHaveFocus();
    await userEvent.click(next); // nothing after the last page
    expect(ids()).toEqual([11, 12]);
    await userEvent.click(previous);
    expect(ids()).toEqual([6, 7, 8, 9, 10]);
  });

  test("a full list says it is the latest 50, a short one has no buttons", async () => {
    open(STATS, many(50));
    expect(await screen.findByText("1–5 of the latest 50")).toBeInTheDocument();
    cleanup();
    open(STATS, many(3));
    expect(await screen.findByText("1–3 of 3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
  });
});

describe("User Management on desktop", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("min-width"), addEventListener() {}, removeEventListener() {} })));
  afterEach(() => vi.unstubAllGlobals());
  const second = { user_id: 4, full_name: "Siti Aminah", email: "siti@mail.com", role: "admin", status: "active", created_at: "2026-06-03T10:00:00" };
  const open = async (users, extra) => {
    const api = adminApi({ "GET /admin/users": [200, { users }], ...extra });
    renderApp("/admin/users");
    await screen.findByRole("table", { name: "Administrators" });
    return api;
  };
  // The menus are closed, so they are looked up as hidden. jsdom cannot open a popover.
  const menu = (name) => {
    const items = within(document.getElementById(`menu-${[...USERS.users, second].find((u) => u.full_name === name).user_id}`));
    return { getByRole: (role, options) => items.getByRole(role, { ...options, hidden: true }) };
  };
  const patches = (api) => api.mock.calls.filter(([, o]) => o.method === "PATCH").map(([url, o]) => [url, JSON.parse(o.body)]);

  test("the current administrator is marked and cannot deactivate themselves", async () => {
    const api = await open([...USERS.users, second]);
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(screen.getByText("You").closest("tr")).toHaveTextContent("admin@cardioxplain.com");
    const own = menu("Admin").getByRole("menuitem", { name: /Deactivate Account/ });
    expect(own).toHaveAttribute("aria-disabled", "true");
    expect(own).toHaveTextContent("You cannot deactivate your own account.");
    await userEvent.click(own);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menu("Admin").getByRole("menuitem", { name: "Change Role" })).toHaveAttribute("aria-disabled", "false"); // another one is active
    expect(menu("Siti Aminah").getByRole("menuitem", { name: "Deactivate Account" })).toHaveAttribute("aria-disabled", "false");
    expect(patches(api)).toEqual([]);
  });

  test("the only active administrator keeps the role", async () => {
    await open([...USERS.users, { ...second, status: "inactive" }]);
    const role = menu("Admin").getByRole("menuitem", { name: /Change Role/ });
    expect(role).toHaveTextContent("This is the only active administrator.");
    await userEvent.click(role);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("deactivating asks first, starts on Cancel, and reactivating is one click", async () => {
    let ali = USERS.users[1];
    const api = await open(USERS.users, { "PATCH /admin/users/3": (body) => [200, { user: (ali = { ...ali, ...body }) }] });
    await userEvent.click(menu("Ali Ahmad").getByRole("menuitem", { name: "Deactivate Account" }));
    let dialog = screen.getByRole("dialog", { name: "Deactivate this account?" });
    expect(dialog).toHaveTextContent("ali@mail.com");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(patches(api)).toEqual([]);
    expect(screen.getByRole("button", { name: "Actions for Ali Ahmad" })).toHaveFocus();
    await userEvent.click(menu("Ali Ahmad").getByRole("menuitem", { name: "Deactivate Account" }));
    dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByText("Ali Ahmad was deactivated.")).toBeInTheDocument();
    expect(screen.getByText("inactive")).toBeInTheDocument();
    await userEvent.click(menu("Ali Ahmad").getByRole("menuitem", { name: "Reactivate Account" }));
    expect(await screen.findByText("Ali Ahmad is active again.")).toBeInTheDocument();
    expect(patches(api).map(([, body]) => body)).toEqual([{ status: "inactive" }, { status: "active" }]);
  });

  test("a new role moves the account to the other group", async () => {
    const api = await open(USERS.users, { "PATCH /admin/users/3": (body) => [200, { user: { ...USERS.users[1], ...body } }] });
    await userEvent.click(menu("Ali Ahmad").getByRole("menuitem", { name: "Change Role" }));
    const dialog = screen.getByRole("dialog", { name: "Change role" });
    const save = within(dialog).getByRole("button", { name: "Change Role" });
    expect(save).toBeDisabled(); // nothing changed yet
    await userEvent.click(within(dialog).getByRole("radio", { name: /Administrator/ }));
    await userEvent.click(save);
    expect(await screen.findByText("Ali Ahmad is now in Administrators.")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Administrators" })).getByText("ali@mail.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions for Ali Ahmad" })).toHaveFocus();
    expect(patches(api)).toEqual([["/api/admin/users/3", { role: "admin" }]]);
  });

  test("a new password shows the server's rule, then is saved", async () => {
    const rule = "Password must contain at least 8 characters including uppercase, lowercase, and a number.";
    await open(USERS.users, { "PATCH /admin/users/3": (body) => (body.password === "NewPass99" ? [200, { user: USERS.users[1] }]
      : [400, { error: "Please correct the highlighted fields.", fields: { password: rule } }]) });
    await userEvent.click(menu("Ali Ahmad").getByRole("menuitem", { name: "Set New Password" }));
    const dialog = screen.getByRole("dialog", { name: "Set a new password" });
    const field = within(dialog).getByLabelText("New password");
    expect(field).toHaveFocus();
    await userEvent.type(field, "short{Enter}");
    expect(await within(dialog).findByText(rule)).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, "NewPass99{Enter}");
    expect(await screen.findByText("New password set for Ali Ahmad.")).toBeInTheDocument();
  });

  test("changes to your own account say what happens to you", async () => {
    await open([...USERS.users, second]);
    await userEvent.click(menu("Admin").getByRole("menuitem", { name: "Set New Password" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("You will be signed out");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(menu("Admin").getByRole("menuitem", { name: "Change Role" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("radio", { name: /General User/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("You will lose access to the administrator pages.");
  });

  test("a refusal from the server is shown in the dialog", async () => {
    await open([...USERS.users, second], { "PATCH /admin/users/4": [400, { error: "At least one active administrator account must exist." }] });
    await userEvent.click(menu("Siti Aminah").getByRole("menuitem", { name: "Deactivate Account" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Deactivate" }));
    expect(await within(screen.getByRole("dialog")).findByText("At least one active administrator account must exist.")).toBeInTheDocument();
  });

  test("search looks in names and emails", async () => {
    await open(USERS.users);
    const box = screen.getByRole("searchbox", { name: "Search accounts" });
    await userEvent.type(box, " ALI@ ");
    expect(screen.getByText("Ali Ahmad")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Administrators" })).not.toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, "zzz");
    expect(screen.getByText("No account matches this search.")).toBeInTheDocument();
    await userEvent.clear(box);
    expect(screen.getByRole("table", { name: "Administrators" })).toBeInTheDocument();
  });
});
