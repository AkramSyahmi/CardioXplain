import { logAction, logDescription } from "./format.js";

test("activity log codes read as plain words", () => {
  expect(logAction("DEACTIVATE_USER")).toBe("User deactivated");
  expect(logAction("SOME_NEW_CODE")).toBe("Some new code");
  expect(logDescription("prediction_id=26 length=7")).toBe("Assessment #26, 7-day plan");
  expect(logDescription("prediction_id=26 week=2")).toBe("Assessment #26, week 2");
  expect(logDescription("user_id=3 role=general_user")).toBe("User #3, General User");
  expect(logDescription("user_id=3 general_user->admin")).toBe("User #3, General User to Administrator");
  expect(logDescription("failed: empty reply")).toBe("Failed: empty reply");
  expect(logDescription(null)).toBe("");
});
