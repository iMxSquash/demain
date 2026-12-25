"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useActionState,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/button";
import { WRAPPING_LINK_CLASS } from "../../components/button-class";
import { CheckLine } from "../../components/check-line";
import { CONTROL_PANEL_CLASS, Notice, NOTICE_BOX_CLASS } from "../../components/notice";
import type { UpdateStatus } from "../../ledger/update-check";
import type { UpdaterView } from "../../storage/update-files";
import { focusContentIfLost } from "../content-focus";
import { FieldError, FormField } from "../form-field";
import { Modal } from "../modal";
import { PasswordInput } from "../password-input";
import { requestUpdateAction, type RequestUpdateState } from "../updates/actions";
import {
  decideProgressPoll,
  isProgressStalled,
  POLL_INTERVAL_MS,
  POLL_TIMEOUT_MS,
  runningStepOf,
  type LastUpdate,
  type PollDecision,
  type RunningUpdateStep,
} from "../updates/update-progress";
import { useFocusFirstError } from "../use-focus-first-error";

const UPDATE_COMMAND = "docker compose pull && docker compose up -d";

function InstallUpdateForm({
  version,
  onClose,
  onRequested,
}: {
  version: string;
  onClose: () => void;
  onRequested: () => void;
}) {
  const t = useTranslations("settings.updates");
  const common = useTranslations("common");
  const passwordId = useId();
  const [state, formAction, isPending] = useActionState<RequestUpdateState | null, FormData>(
    async (previous, formData) => {
      const result = await requestUpdateAction(previous, formData);
      if (result === null) onRequested();
      return result;
    },
    null,
  );
  const formRef = useFocusFirstError(state);
  const passwordError = state?.field === "password" ? state.message : undefined;

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="version" value={version} />
      <FormField id={passwordId} label={common("accountPassword")} error={passwordError}>
        <PasswordInput id={passwordId} name="password" required autoComplete="current-password" />
      </FormField>
      {state !== null && state.field === undefined ? <FieldError message={state.message} /> : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          pending={isPending}
          pendingLabel={common("pending")}
        >
          {t("install")}
        </Button>
      </div>
    </form>
  );
}

interface InstallUpdateProps {
  installedVersion: string;
  update: UpdateStatus["update"];
  updater: UpdaterView | null;
  lastUpdate: LastUpdate | null;
}

/**
 * Available version panel, password confirmation dialog, live progress polling and last-update
 * outcome for the Updates section of Settings.
 */
export function InstallUpdate({
  installedVersion,
  update,
  updater,
  lastUpdate,
}: InstallUpdateProps) {
  const t = useTranslations("settings.updates");
  const router = useRouter();
  const serverStep = runningStepOf(updater);
  const isPolling = serverStep !== null;

  const [isOpen, setIsOpen] = useState(false);
  const [dialogVersion, setDialogVersion] = useState(update?.version ?? "");
  const [liveStep, setLiveStep] = useState<RunningUpdateStep | null>(null);
  const [stalled, setStalled] = useState(false);

  const progressRef = useRef<HTMLParagraphElement>(null);
  const moveFocusToProgress = useRef(false);
  const wasRunning = useRef(false);

  const activeStep = isPolling ? (liveStep ?? serverStep) : null;

  const focusProgressIfPending = useCallback(() => {
    if (!moveFocusToProgress.current) return;
    requestAnimationFrame(() => {
      const target = progressRef.current;
      if (target === null) return;
      target.focus({ preventScroll: true });
      // A modal exit animation keeps the page inert until `dialog.close()` fires `onClose`.
      if (document.activeElement === target) {
        moveFocusToProgress.current = false;
      }
    });
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    focusProgressIfPending();
  }, [focusProgressIfPending]);

  const handleRequested = useCallback(() => {
    moveFocusToProgress.current = true;
    setIsOpen(false);
  }, []);

  // Next.js hides a page it leaves with its state: coming back must not open the dialog again.
  useLayoutEffect(
    () => () => {
      moveFocusToProgress.current = false;
      setIsOpen(false);
    },
    [],
  );

  // Handles the case where the progress node arrives after the dialog has already closed.
  useEffect(() => {
    if (!isOpen && activeStep !== null) {
      focusProgressIfPending();
    }
  }, [isOpen, activeStep, focusProgressIfPending]);

  // If the progress region leaves while focused (e.g. an error arrived without a reload), keep focus off body.
  useEffect(() => {
    if (wasRunning.current && activeStep === null) {
      focusContentIfLost();
    }
    wasRunning.current = activeStep !== null;
  }, [activeStep]);

  // Next.js hides a page instead of unmounting it: a change while hidden must not move focus.
  useEffect(
    () => () => {
      wasRunning.current = false;
    },
    [],
  );

  useEffect(() => {
    if (!isPolling) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastValidAt = Date.now();
    let active = true;

    const scheduleNext = () => {
      if (!active) return;
      timer = setTimeout(() => {
        void poll();
      }, POLL_INTERVAL_MS);
    };

    const poll = async () => {
      if (!active) return;
      let decision: PollDecision = { kind: "retry" };
      try {
        const response = await fetch("/updates/progress", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(POLL_TIMEOUT_MS)]),
        });
        if (!active) return;
        let body: unknown = null;
        if (response.ok && response.status !== 401 && !response.redirected) {
          try {
            body = await response.json();
          } catch {
            body = null;
          }
        }
        decision = decideProgressPoll(
          { status: response.status, redirected: response.redirected, ok: response.ok, body },
          installedVersion,
        );
      } catch {
        if (!active) return;
        decision = { kind: "retry" };
      }

      if (!active) return;
      if (decision.kind === "step") {
        lastValidAt = Date.now();
        setStalled(false);
        setLiveStep(decision.step);
        scheduleNext();
        return;
      }
      if (decision.kind === "reload") {
        window.location.reload();
        return;
      }
      if (decision.kind === "refresh") {
        // Asked again until the refreshed page stops the polling: one refresh can fail.
        router.refresh();
        scheduleNext();
        return;
      }
      if (isProgressStalled(lastValidAt, Date.now())) {
        setStalled(true);
      }
      scheduleNext();
    };

    scheduleNext();
    return () => {
      active = false;
      if (timer !== null) clearTimeout(timer);
      controller.abort();
      setLiveStep(null);
      setStalled(false);
    };
  }, [isPolling, installedVersion, router]);

  const hasUpdater = updater !== null;
  const failure = lastUpdate?.failure ?? null;
  const showConfirmation = activeStep === null && lastUpdate !== null && failure === null;
  const showFailure = activeStep === null && lastUpdate !== null && failure !== null;
  const showButton = activeStep === null && update !== null && hasUpdater;
  const showCommand =
    activeStep === null && update !== null && (!hasUpdater || failure === "setup");
  const showPanel = activeStep !== null || update !== null;

  return (
    <>
      {showConfirmation ? (
        <div role="status">
          <CheckLine className={NOTICE_BOX_CLASS}>
            {t("updated", { version: lastUpdate.version })}
          </CheckLine>
        </div>
      ) : null}

      {showFailure ? (
        <Notice tone="error">{t(`failures.${failure}`, { version: lastUpdate.version })}</Notice>
      ) : null}

      {showPanel ? (
        <div>
          <div className={`flex flex-col gap-3 ${CONTROL_PANEL_CLASS}`}>
            {update === null ? null : (
              <>
                <p className="font-medium">{t("available", { version: update.version })}</p>
                <a
                  href={update.notesUrl}
                  rel="noreferrer"
                  className={`self-start ${WRAPPING_LINK_CLASS}`}
                >
                  {t("notes", { version: update.version })}
                </a>
              </>
            )}

            {activeStep === null ? null : (
              <p ref={progressRef} tabIndex={-1} role="status">
                {t(`steps.${activeStep.state}`, { version: activeStep.version })}
              </p>
            )}

            {showButton ? (
              <Button
                type="button"
                variant="primary"
                aria-haspopup="dialog"
                onClick={() => {
                  moveFocusToProgress.current = false;
                  setDialogVersion(update.version);
                  setIsOpen(true);
                }}
                className="self-start"
              >
                {t("install")}
              </Button>
            ) : null}

            {showCommand ? (
              <>
                <p>{t("command")}</p>
                <code className="block font-mono text-caption wrap-anywhere select-all">
                  {UPDATE_COMMAND}
                </code>
              </>
            ) : null}
          </div>

          {activeStep === null ? null : (
            <div role="status">
              {stalled ? <Notice className="mt-3">{t("stalled")}</Notice> : null}
            </div>
          )}
        </div>
      ) : null}

      {hasUpdater || isOpen ? (
        <Modal
          isOpen={isOpen}
          onClose={close}
          title={t("dialog.title", { version: dialogVersion })}
        >
          <div className="flex flex-col gap-6">
            <p className="text-text-muted">{t("dialog.downtime")}</p>
            <div className="flex flex-col gap-2">
              <p className="text-text-muted">{t("dialog.backupFirst")}</p>
              <Link href="/backup" className={`-ml-0.75 self-start ${WRAPPING_LINK_CLASS}`}>
                {t("dialog.backupLink")}
              </Link>
            </div>
            <InstallUpdateForm
              version={dialogVersion}
              onClose={close}
              onRequested={handleRequested}
            />
          </div>
        </Modal>
      ) : null}
    </>
  );
}
