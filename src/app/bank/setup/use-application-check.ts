"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { checkBankApplicationAction, saveBankApplicationAction } from "./actions";
import { MAX_APPLICATION_FILE_BYTES } from "./application-file";
import { isApplicationReady, type SetupCheck } from "./setup-check";
import { setupStepPath, type SetupStep } from "./setup-steps";

const AUTOMATIC_CHECK_GAP_MS = 5000;

interface Found {
  /** What was found on one step says nothing on another. */
  step: SetupStep;
  check: SetupCheck | null;
  hasFailed: boolean;
}

const NOTHING_FOUND = { check: null, hasFailed: false };

/** The checks of the application at Enable Banking, one at a time, and what the last one found. */
export function useApplicationCheck(step: SetupStep) {
  const router = useRouter();
  const [found, setFound] = useState<Found | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const { check, hasFailed } = found?.step === step ? found : NOTHING_FOUND;
  const isRunning = useRef(false);
  const startedAt = useRef(0);
  const chosenFile = useRef<File | null>(null);
  const isFileWaiting = useRef(false);
  /** Null once the user left the step: a late answer must not take them back. */
  const shownStep = useRef<SetupStep | null>(step);
  const lastRequest = useRef<() => Promise<SetupCheck>>(null);

  useEffect(() => {
    shownStep.current = step;
    return () => {
      shownStep.current = null;
    };
  }, [step]);

  /** `from` is the step the request belongs to: the user can have changed step since. */
  async function run(request: () => Promise<SetupCheck>, from = step) {
    if (isRunning.current) return;
    isRunning.current = true;
    startedAt.current = Date.now();
    lastRequest.current = request;
    // The last outcome stays meanwhile, so the control that has the focus does not leave.
    setIsChecking(true);
    try {
      const result = await request();
      // The user already chose another file: only what it gives matters.
      if (isFileWaiting.current) return;
      // From here and not from an effect: a page shown again runs its effects again.
      if (from === 3 && isApplicationReady(result)) {
        // Step 4 must not open on a message.
        setFound({ step: 4, check: result.status === "ready" ? result : null, hasFailed: false });
        if (shownStep.current === 3) router.push(setupStepPath(4));
      } else {
        setFound({ step: from, check: result, hasFailed: false });
      }
    } catch (error) {
      console.error("Checking the Enable Banking application failed", error);
      setFound((last) => ({
        step: from,
        check: last?.step === from ? last.check : null,
        hasFailed: true,
      }));
    } finally {
      isRunning.current = false;
      setIsChecking(false);
      if (isFileWaiting.current) void sendChosenFile();
    }
  }

  function sendChosenFile(applicationId?: string) {
    isFileWaiting.current = false;
    const file = chosenFile.current;
    if (file === null) return;
    return run(async () => {
      if (file.size > MAX_APPLICATION_FILE_BYTES) {
        return { status: "refused", problem: "keyInvalid" };
      }
      const formData = new FormData();
      formData.set("file", file);
      if (applicationId !== undefined) formData.set("applicationId", applicationId);
      return saveBankApplicationAction(formData);
    }, 3);
  }

  return {
    check,
    isChecking,
    hasFailed,
    sendFile(file: File) {
      chosenFile.current = file;
      // The field already shows it: it is sent once the check that runs is over.
      if (isRunning.current) isFileWaiting.current = true;
      else void sendChosenFile();
    },
    sendAgain(applicationId: string) {
      void sendChosenFile(applicationId);
    },
    checkSaved() {
      void run(checkBankApplicationAction);
    },
    retry() {
      if (lastRequest.current) void run(lastRequest.current);
    },
    checkIfDue() {
      if (Date.now() - startedAt.current >= AUTOMATIC_CHECK_GAP_MS) {
        void run(checkBankApplicationAction);
      }
    },
  };
}

export type ApplicationCheck = ReturnType<typeof useApplicationCheck>;
