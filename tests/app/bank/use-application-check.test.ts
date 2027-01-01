import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SetupStep } from "../../../src/app/bank/setup/setup-steps";
import { useApplicationCheck } from "../../../src/app/bank/setup/use-application-check";

const mocks = vi.hoisted(() => ({ push: vi.fn(), save: vi.fn(), check: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("../../../src/app/bank/setup/actions", () => ({
  saveBankApplicationAction: mocks.save,
  checkBankApplicationAction: mocks.check,
}));

const FILE = new File(["key"], "key.pem");
const settled = () => new Promise((resolve) => setImmediate(resolve));

// The hook runs once, on the server: its state never changes, only what it sends and opens is tested.
function applicationCheck(step: SetupStep) {
  let hook: ReturnType<typeof useApplicationCheck> | undefined;
  function Page() {
    hook = useApplicationCheck(step);
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  return hook!;
}

describe("useApplicationCheck", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T10:00:00Z") });
    mocks.push.mockReset();
    mocks.save.mockReset().mockResolvedValue({ status: "refused", problem: "idInvalid" });
    mocks.check.mockReset().mockResolvedValue({ status: "todo", problem: "inactive" });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends the file at once, then the same one with the typed id", async () => {
    const application = applicationCheck(3);
    application.sendFile(FILE);
    await settled();
    application.sendAgain("typed");
    await settled();

    const sent = mocks.save.mock.calls.map(([form]) => [...(form as FormData).entries()]);
    expect(sent).toEqual([
      [["file", FILE]],
      [
        ["file", FILE],
        ["applicationId", "typed"],
      ],
    ]);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("does not send a file over 16 KB", async () => {
    applicationCheck(3).sendFile(new File(["x".repeat(16 * 1024 + 1)], "key.pem"));
    await settled();

    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each([{ status: "ready" }, { status: "todo", problem: "inactive" }])(
    "opens step 4 from step 3 once the application is %j",
    async (result) => {
      mocks.save.mockResolvedValue(result);
      applicationCheck(3).sendFile(FILE);
      await settled();

      expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/bank/setup?step=4");
    },
  );

  it("never runs two checks at once, and stays on step 4", async () => {
    const application = applicationCheck(4);
    application.checkSaved();
    application.checkSaved();
    application.checkIfDue();
    await settled();

    expect(mocks.check).toHaveBeenCalledOnce();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("sends a file chosen during a check once it is over, and forgets the first one", async () => {
    const other = new File(["other"], "other.pem");
    mocks.save.mockResolvedValueOnce({ status: "ready" });
    const application = applicationCheck(3);
    application.sendFile(FILE);
    application.sendFile(other);
    expect(mocks.save).toHaveBeenCalledOnce();
    await settled();

    expect(mocks.save.mock.calls.map(([form]) => (form as FormData).get("file"))).toEqual([
      FILE,
      other,
    ]);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("checks by itself at most once every 5 seconds, a click included", async () => {
    const application = applicationCheck(4);
    application.checkSaved();
    await settled();
    vi.advanceTimersByTime(4999);
    application.checkIfDue();
    expect(mocks.check).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(1);
    application.checkIfDue();
    await settled();
    expect(mocks.check).toHaveBeenCalledTimes(2);
  });

  it("tries the same request again after a failure, which it logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.save.mockRejectedValueOnce(new Error("offline"));
    const application = applicationCheck(3);
    application.retry();
    application.sendFile(FILE);
    await settled();
    expect(log).toHaveBeenCalledOnce();

    application.retry();
    await settled();
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });
});
