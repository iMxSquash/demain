export const SETUP_STEPS = [1, 2, 3, 4] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const SETUP_PATH = "/bank/setup";

export function setupStepPath(step: SetupStep): string {
  return `${SETUP_PATH}?step=${step}`;
}

/** The step of the address. An unknown one gives the first step that is still to do. */
export function readSetupStep(value: unknown, hasApplication: boolean): SetupStep {
  return SETUP_STEPS.find((step) => String(step) === value) ?? (hasApplication ? 4 : 1);
}
