import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setToken } from "./api.js";
import { formatDay, groupNarrative, logDescription, pointsVersus } from "./format.js";
import { rich, setLanguage, t } from "./i18n.jsx";
import ms from "./locales/ms.js";
import { mockApi, renderApp, RESULT, USER } from "./test/helpers.jsx";

const sources = import.meta.glob(["./**/*.{js,jsx}", "!./**/*.test.*", "!./test/**"], { query: "?raw", import: "default", eager: true });

beforeEach(() => localStorage.clear());
afterEach(() => act(() => setLanguage("en")));

test("every text on the pages has a Malay translation", () => {
  const texts = Object.values(sources).flatMap((code) => [...code.matchAll(/\b(?:t|rich)\(\s*("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1])));
  expect(texts.length).toBeGreaterThan(250);
  expect(texts.filter((text) => !Object.hasOwn(ms, text))).toEqual([]);
});

test("translations keep every {value}, <mark> and number", () => {
  const parts = (text) => (text.match(/\{\w+\}|<\/?\w+>|\d+/g) ?? []).sort().join(" ");
  expect(Object.entries(ms).filter(([en, malay]) => parts(en) !== parts(malay)).map(([en]) => en)).toEqual([]);
});

test("a text without a translation stays English", () => {
  act(() => setLanguage("ms"));
  expect(t("Not in the list")).toBe("Not in the list");
  expect(t(undefined)).toBe(undefined);
  render(<p>{rich("<b>Not saved:</b> this chat clears when you leave or refresh the page.")}</p>);
  expect(screen.getByText("Tidak disimpan:").tagName).toBe("B");
});

test("dates, points and log lines follow the language", () => {
  act(() => setLanguage("ms"));
  expect(formatDay("2026-11-16")).toBe("Isn 16 Nov 2026");
  expect(pointsVersus(-5, "highest")).toBe("5 mata lebih rendah daripada yang tertinggi");
  expect(logDescription("prediction_id=26 length=7")).toBe("Penilaian #26, Pelan 7 hari");
});

test("a Malay explanation is grouped like an English one", () => {
  const groups = groupNarrative("Risiko anda tinggi. Tekanan darah menambah 24 mata. Merokok juga memberi kesan. Sila berbincang dengan profesional kesihatan.");
  expect(groups.opening).toBe("Risiko anda tinggi.");
  expect(groups.advice).toBe("Sila berbincang dengan profesional kesihatan.");
});

test("the login page switches at once, keeps what was typed and remembers the choice", async () => {
  mockApi({});
  renderApp("/login");
  await userEvent.type(screen.getByLabelText("Email address"), "ali@mail.com");
  await userEvent.click(screen.getByRole("button", { name: "Bahasa Melayu", hidden: true }));
  expect(screen.getByRole("heading", { name: "Selamat kembali" })).toBeInTheDocument();
  expect(screen.getByLabelText("Alamat e-mel")).toHaveValue("ali@mail.com");
  expect(document.documentElement.lang).toBe("ms");
  expect(localStorage.getItem("cx-language")).toBe("ms");
});

test("a saved English explanation is translated once and requests carry the language", async () => {
  act(() => setLanguage("ms"));
  setToken("token");
  const saved = { ...RESULT, prediction_date: "2026-06-12T08:48:00", narrative: { text: "Your risk is moderate.", language: "en" } };
  const fetch = mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, saved],
    "POST /history/7/translate": [200, { narrative: { text: "Risiko anda sederhana.", language: "ms" } }] });
  renderApp("/result/7");
  expect(await screen.findByText("Risiko anda sederhana.")).toBeInTheDocument();
  expect(screen.queryByText(/Sedang menterjemah/)).not.toBeInTheDocument();
  expect(fetch.mock.calls.every(([, options]) => options.headers["Accept-Language"] === "ms")).toBe(true);
});

test("when the translation fails the original stays, with a way to try again", async () => {
  act(() => setLanguage("ms"));
  setToken("token");
  const saved = { ...RESULT, prediction_date: "2026-06-12T08:48:00", narrative: { text: "Your risk is moderate.", language: "en" } };
  mockApi({ "GET /auth/me": [200, { user: USER }], "GET /history/7": [200, saved], "POST /history/7/translate": [503, { error: "x" }] });
  renderApp("/result/7");
  await waitFor(() => expect(screen.getByRole("button", { name: "Cuba Lagi" })).toBeInTheDocument());
  expect(screen.getByText("Your risk is moderate.")).toBeInTheDocument();
});
