"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { failedIdentifiedFile, type IdentifiedFile } from "./file-groups";
import { identifyFileAction } from "./identify-actions";
import { failedStagedFile, type StagedFile } from "./import-form-data";
import { stageFileAction } from "./stage-actions";
import {
  readInTurn,
  stageSources,
  stagingForm,
  type ChoicesBySource,
  type SourceChoices,
} from "./stage-sources";

export interface Staging {
  current: number;
  total: number;
  name: string;
}

/** Reads files through the server one after the other; nothing is recorded by a reading. */
export function useStaging() {
  const t = useTranslations("imports");
  const [staging, setStaging] = useState<Staging | null>(null);

  async function stageOne(
    file: File,
    accountText: string,
    choices: SourceChoices,
  ): Promise<StagedFile> {
    try {
      return await stageFileAction(stagingForm(file, accountText, choices));
    } catch (error) {
      // A file that fails must not stop the next ones: it gets a card that says so.
      console.error("Import staging failed", error);
      return failedStagedFile(file.name, t("staged.readFailed"));
    }
  }

  const showProgress = (total: number) => (current: number, file: File) =>
    setStaging({ current, total, name: file.name });

  async function stageFiles(files: File[], accountText: string, choices: ChoicesBySource) {
    const staged = await stageSources(
      files,
      choices,
      (file, chosen) => stageOne(file, accountText, chosen),
      showProgress(files.length),
    );
    setStaging(null);
    return staged;
  }

  async function identifyOne(file: File): Promise<IdentifiedFile> {
    try {
      const formData = new FormData();
      formData.set("file", file);
      return await identifyFileAction(formData);
    } catch (error) {
      console.error("Import identification failed", error);
      return failedIdentifiedFile(file.name, t("staged.readFailed"));
    }
  }

  /** Finds which account each file is about, before one is chosen to read them for. */
  async function identifyFiles(files: File[]) {
    const identified = await readInTurn(files, identifyOne, showProgress(files.length));
    setStaging(null);
    return identified;
  }

  return { staging, stageOne, stageFiles, identifyFiles };
}
