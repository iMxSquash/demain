import { describe, expect, it } from "vitest";

import { findApplicationId } from "../../../src/app/bank/setup/application-file";
import {
  isApplicationReady,
  outcomesOf,
  type SetupCheck,
} from "../../../src/app/bank/setup/setup-check";
import { readSetupStep, setupStepPath } from "../../../src/app/bank/setup/setup-steps";

const ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("the id of the application", () => {
  it.each([
    `${ID}.pem`,
    `${ID} (1).pem`,
    `  ${ID}\n`,
    `${ID}-11111111-2222-4333-8444-555555555555`,
  ])("is the first UUID of %j", (text) => expect(findApplicationId(text)).toBe(ID));

  it("is missing from another name", () => {
    expect(findApplicationId("key.pem")).toBeNull();
  });
});

describe("the step of the address", () => {
  it.each(["1", "2", "3", "4"])("is read from ?step=%s", (step) => {
    expect(readSetupStep(step, false)).toBe(Number(step));
    expect(setupStepPath(readSetupStep(step, true))).toBe(`/bank/setup?step=${step}`);
  });

  it.each([undefined, "0", "5", "1.0", "", ["2", "3"]])(
    "is the first one still to do for %j",
    (step) => {
      expect(readSetupStep(step, false)).toBe(1);
      expect(readSetupStep(step, true)).toBe(4);
    },
  );
});

describe("the three checks of step 3", () => {
  const outcomes = (check: SetupCheck) => outcomesOf(check).map(({ outcome }) => outcome);

  it.each<[SetupCheck, string[], boolean]>([
    [{ status: "ready" }, ["passed", "passed", "passed"], true],
    [{ status: "todo", problem: "inactive" }, ["passed", "passed", "passed"], true],
    [{ status: "todo", problem: "redirectMissing" }, ["passed", "passed", "failed"], false],
    [{ status: "refused", problem: "sandbox" }, ["passed", "failed", "unknown"], false],
    [{ status: "refused", problem: "keyInvalid" }, ["failed", "unknown", "unknown"], false],
    [{ status: "refused", problem: "idInvalid" }, ["failed", "unknown", "unknown"], false],
    [{ status: "refused", problem: "credentialsRefused" }, ["failed", "unknown", "unknown"], false],
    [{ status: "refused", problem: "unreachable" }, ["unknown", "unknown", "unknown"], false],
  ])("tells %j", (check, expected, isReady) => {
    expect(outcomes(check)).toEqual(expected);
    expect(isApplicationReady(check)).toBe(isReady);
  });
});
