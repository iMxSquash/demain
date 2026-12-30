import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { IdentifiedFile } from "../../../src/app/imports/identify-actions";
import { useStaging } from "../../../src/app/imports/use-staging";

const server = vi.hoisted(() => ({ identify: vi.fn(), stage: vi.fn() }));

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("../../../src/app/imports/identify-actions", () => ({
  identifyFileAction: server.identify,
}));
vi.mock("../../../src/app/imports/stage-actions", () => ({ stageFileAction: server.stage }));

const FILES = ["march.pdf", "april.pdf", "may.pdf"].map((name) => new File(["x"], name));
const readFile = (formData: FormData): IdentifiedFile => ({
  fileName: (formData.get("file") as File).name,
  status: "ready",
  message: "",
  account: null,
});

// The hook runs once, on the server: its progress never changes, only its readings are tested.
function staging() {
  let hook: ReturnType<typeof useStaging> | undefined;
  function Page() {
    hook = useStaging();
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  return hook!;
}

describe("useStaging", () => {
  beforeEach(() => {
    server.identify.mockReset().mockImplementation(async (form: FormData) => readFile(form));
    server.stage.mockReset().mockImplementation(async (form: FormData) => readFile(form));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("identifies the files in turn, without sending an account", async () => {
    const identified = await staging().identifyFiles(FILES);

    expect(identified.map(({ fileName }) => fileName)).toEqual(FILES.map(({ name }) => name));
    expect(server.identify).toHaveBeenCalledTimes(3);
    expect([...(server.identify.mock.calls[0]![0] as FormData).keys()]).toEqual(["file"]);
  });

  it("goes on when the request of one file fails", async () => {
    const failed = { fileName: "april.pdf", status: "failed", message: "staged.readFailed" };
    for (const request of [server.identify, server.stage]) {
      request.mockImplementation(async (form: FormData) => {
        const read = readFile(form);
        if (read.fileName === "april.pdf") throw new Error("offline");
        return read;
      });
    }
    const { identifyFiles, stageFiles } = staging();

    for (const files of [
      await identifyFiles(FILES),
      await stageFiles(FILES, "1", { columns: {}, mappings: {} }),
    ]) {
      expect(files.map(({ status }) => status)).toEqual(["ready", "failed", "ready"]);
      expect(files[1]).toMatchObject(failed);
    }
  });
});
