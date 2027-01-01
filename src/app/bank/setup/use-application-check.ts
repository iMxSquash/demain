"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { checkBankApplicationAction, saveBankApplicationAction } from "./actions";
import { MAX_APPLICATION_FILE_BYTES } from "./application-file";
import { isApplicationReady, type SetupCheck } from "./setup-check";
import { setupStepPath, type SetupStep } from "./setup-steps";

const AUTOMATIC_CHECK_GAP_MS = 5000;

/** The checks of the application at Enable Banking, one at a time, and what the last one found. */
export function useApplicationCheck(step: SetupStep) {
  const router = useRouter();
  const [check, setCheck] = useState<SetupCheck | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const isRunning = useRef(false);
  const startedAt = useRef(0);
  const chosenFile = useRef<File | null>(null);
  const lastRequest = useRef<() => Promise<SetupCheck>>(null);

  async function run(request: () => Promise<SetupCheck>) {
    if (isRunning.current) return;
    isRunning.current = true;
    startedAt.current = Date.now();
    lastRequest.current = request;
    // The last outcome stays meanwhile, so the control that has the focus does not leave.
    setIsChecking(true);
    try {
      const result = await request();
      setHasFailed(false);
      // From here and not from an effect: a page shown again runs its effects again.
      if (step === 3 && isApplicationReady(result)) {
        // Step 4 must not open on a message.
        setCheck(result.status === "ready" ? result : null);
        router.push(setupStepPath(4));
      } else {
        setCheck(result);
      }
    } catch (error) {
      console.error("Checking the Enable Banking application failed", error);
      setHasFailed(true);
    } finally {
      isRunning.current = false;
      setIsChecking(false);
    }
  }

  function send(file: File, applicationId?: string) {
    return run(() => {
      const formData = new FormData();
      formData.set("file", file);
      if (applicationId !== undefined) formData.set("applicationId", applicationId);
      return saveBankApplicationAction(formData);
    });
  }

  return {
    check,
    isChecking,
    hasFailed,
    sendFile(file: File) {
      if (isRunning.current) return;
      if (file.size > MAX_APPLICATION_FILE_BYTES) {
        setHasFailed(false);
        setCheck({ status: "refused", problem: "keyInvalid" });
        return;
      }
      chosenFile.current = file;
      void send(file);
    },
    sendAgain(applicationId: string) {
      if (chosenFile.current) void send(chosenFile.current, applicationId);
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
