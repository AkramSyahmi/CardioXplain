import { bmiRange, groupNarrative, logAction, logDescription, pointsVersus, timeBetween } from "./format.js";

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

test("time between two assessments uses the biggest whole unit", () => {
  expect(timeBetween("2026-11-22T01:22:10", "2026-11-22T01:22:50")).toBe("Less than a minute");
  expect(timeBetween("2026-11-22T01:12:00", "2026-11-22T01:22:00")).toBe("10 minutes");
  expect(timeBetween("2026-11-22T01:00:00", "2026-11-22T02:30:00")).toBe("1 hour");
  expect(timeBetween("2026-05-01T10:00:00", "2026-06-12T08:48:00")).toBe("41 days");
});

test("points against another result and BMI ranges", () => {
  expect([-5, -1, 0, 28].map((n) => pointsVersus(n, "highest")))
    .toEqual(["5 pts below highest", "1 pt below highest", "Same as highest", "28 pts above highest"]);
  expect([18.4, 18.5, 24.99, 25, 30].map(bmiRange))
    .toEqual(["underweight", "healthy range", "healthy range", "overweight", "obese"]);
});

test("the written explanation is grouped without changing a word", () => {
  const text = "Your result is **high**, about 86%. Systolic blood pressure (145) added 26.4 points. Cholesterol played a part. "
    + "Your lifestyle may add to it. This is general education, not a diagnosis. Please see a healthcare professional.";
  const groups = groupNarrative(text);
  expect(groups.opening).toBe("Your result is **high**, about 86%.");
  expect(groups.factors).toHaveLength(2);
  expect(groups.advice).toBe("This is general education, not a diagnosis. Please see a healthcare professional.");
  expect([groups.opening, ...groups.factors, groups.advice].join(" ")).toBe(text);
  // Shown as it is: too short, no advice at the end, a list, or bold text running over two groups.
  expect(groupNarrative("One sentence.")).toBeNull();
  expect(groupNarrative("Risk is low. Age matters. Weight matters.")).toBeNull();
  expect(groupNarrative("Risk is low.\n- Age matters.\n\nSee a doctor.")).toBeNull();
  expect(groupNarrative("Risk **is low. Age** matters. See a doctor.")).toBeNull();
});
