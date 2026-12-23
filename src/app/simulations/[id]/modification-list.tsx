"use client";

import { ArrowDown, ArrowUp, CaretDown, PencilSimple, Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { TextWithAmounts } from "../../../components/amount";
import { Button, buttonClass } from "../../../components/button";
import { renderedElement } from "../../../components/focus-after-removal";
import { Icon } from "../../../components/icon";
import { Notice } from "../../../components/notice";
import { FLOATING_SURFACE_CLASS } from "../../../components/picker-class";
import { RowActionLink } from "../../../components/row-actions";
import { afterSubmit, ConfirmationBody, Modal } from "../../modal";
import { IconButton, KeepItButton } from "../scenario-controls";
import { deleteModificationAction, moveModificationAction } from "./modification-actions";
import { ModificationName } from "./modification-name";
import type { MenuItem, ModificationRow } from "./scenario-view";

type Direction = "up" | "down";

const moveButtonId = (id: number, direction: Direction) => `move-${id}-${direction}`;

/** A 44 px place that keeps the icons in columns when a button is not drawn (DESIGN 19). */
function Slot() {
  return <span aria-hidden="true" className="size-11 flex-none" />;
}

/** The siblings that hold the row, and its index among them. */
function placeOf(
  rows: readonly ModificationRow[],
  id: number,
): { siblings: readonly ModificationRow[]; index: number } | null {
  for (const [index, row] of rows.entries()) {
    if (row.id === id) return { siblings: rows, index };
    const inChildren = placeOf(row.children, id);
    if (inChildren !== null) return inChildren;
  }
  return null;
}

interface RowProps {
  row: ModificationRow;
  isDraft: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMove: (id: number, direction: Direction) => void;
  onDelete: (id: number) => void;
}

function MoveButton({
  row,
  direction,
  onMove,
}: Pick<RowProps, "row" | "onMove"> & { direction: Direction }) {
  const t = useTranslations("simulations.editor");

  return (
    <form action={moveModificationAction.bind(null, row.id, direction)} className="contents">
      <IconButton
        type="submit"
        id={moveButtonId(row.id, direction)}
        icon={direction === "up" ? ArrowUp : ArrowDown}
        label={t(direction === "up" ? "moveUp" : "moveDown", { label: row.label })}
        tip={t(direction === "up" ? "moveUpAction" : "moveDownAction")}
        onClick={() => onMove(row.id, direction)}
      />
    </form>
  );
}

function RowActions({ row, isFirst, isLast, onMove, onDelete }: Omit<RowProps, "isDraft">) {
  const t = useTranslations("simulations.editor");
  const simulations = useTranslations("simulations");
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const close = () => setIsDeleteOpen(false);

  return (
    // On a phone the first icon lines up with the text: 12 px of its 44 px are around it.
    <div className="row-actions justify-start! @max-[640px]:-ml-3">
      {isFirst ? <Slot /> : <MoveButton row={row} direction="up" onMove={onMove} />}
      {isLast ? <Slot /> : <MoveButton row={row} direction="down" onMove={onMove} />}
      {row.editHref === null ? (
        <Slot />
      ) : (
        <RowActionLink
          href={row.editHref}
          icon={PencilSimple}
          label={t("editAction")}
          subject={row.label}
        />
      )}
      <IconButton
        type="button"
        icon={Trash}
        tone="negative"
        label={t("delete", { label: row.label })}
        tip={simulations("delete")}
        onClick={() => setIsDeleteOpen(true)}
      />
      <Modal isOpen={isDeleteOpen} onClose={close} title={t("deleteTitle", { label: row.label })}>
        <form action={deleteModificationAction.bind(null, row.id)}>
          <ConfirmationBody message={row.deleteMessage}>
            <KeepItButton onClick={close} />
            <Button
              type="submit"
              variant="destructive"
              onClick={afterSubmit(() => {
                onDelete(row.id);
                close();
              })}
            >
              {simulations("delete")}
            </Button>
          </ConfirmationBody>
        </form>
      </Modal>
    </div>
  );
}

function Row({ row, isDraft, isFirst, isLast, onMove, onDelete }: RowProps) {
  const t = useTranslations("simulations.editor");

  return (
    <li className="border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="grid gap-x-4 gap-y-1 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-start">
        <div className="grid min-w-0 gap-1">
          <ModificationName label={row.label} typeText={row.typeText} />
          {row.summary === null ? null : (
            <p className="max-w-[60ch] text-caption text-text-muted">
              <TextWithAmounts text={row.summary} currency={row.currencies} />
            </p>
          )}
        </div>
        {isDraft ? (
          <RowActions
            row={row}
            isFirst={isFirst}
            isLast={isLast}
            onMove={onMove}
            onDelete={onDelete}
          />
        ) : null}
      </div>
      {isDraft
        ? row.problems.map((problem) => (
            <Notice key={problem} label={t("problemLabel")} className="mt-3">
              {problem} {t("problemEffect")}
            </Notice>
          ))
        : null}
      {row.children.length === 0 ? null : (
        <Rows
          rows={row.children}
          isDraft={isDraft}
          onMove={onMove}
          onDelete={onDelete}
          className="mt-3 border-l border-divider pl-4 @min-[640px]:pl-6"
        />
      )}
      {isDraft && row.addItems !== null ? (
        <div className="mt-3">
          <AddModificationMenu items={row.addItems} event={row.label} />
        </div>
      ) : null}
    </li>
  );
}

function Rows({
  rows,
  isDraft,
  onMove,
  onDelete,
  className = "",
}: {
  rows: readonly ModificationRow[];
  isDraft: boolean;
  className?: string;
} & Pick<RowProps, "onMove" | "onDelete">) {
  return (
    <ol className={className}>
      {rows.map((row, index) => (
        <Row
          key={row.id}
          row={row}
          isDraft={isDraft}
          isFirst={index === 0}
          isLast={index === rows.length - 1}
          onMove={onMove}
          onDelete={onDelete}
        />
      ))}
    </ol>
  );
}

type PendingAction =
  | { kind: "move"; id: number; direction: Direction; index: number }
  | { kind: "delete"; id: number };

/**
 * The modifications in the order they apply (D5). After a move the focus stays on the same button
 * of the moved row, or on the other one once the row reaches an end, and a polite status says
 * where it went. After a delete, whose trigger is gone, the focus goes to "Add a modification".
 */
export function ModificationList({
  rows,
  isDraft,
}: {
  rows: readonly ModificationRow[];
  isDraft: boolean;
}) {
  const t = useTranslations("simulations.editor");
  const pending = useRef<PendingAction | null>(null);
  const [status, setStatus] = useState("");

  // The rows change once the action is saved: React moves or removes the row, which drops the focus.
  useEffect(() => {
    const action = pending.current;
    if (action === null) return;
    pending.current = null;
    const place = placeOf(rows, action.id);
    if (action.kind === "delete") {
      if (place === null) renderedElement("#add-modification")?.focus();
      return;
    }
    // A refused move leaves the row where it was: nothing to announce.
    if (place === null || place.index === action.index) return;
    const other: Direction = action.direction === "up" ? "down" : "up";
    (
      document.getElementById(moveButtonId(action.id, action.direction)) ??
      document.getElementById(moveButtonId(action.id, other))
    )?.focus();
    const row = place.siblings[place.index]!;
    setStatus(t("moved", { label: row.label, position: place.index + 1 }));
  }, [rows, t]);

  return (
    <>
      {rows.length === 0 ? null : (
        <Rows
          rows={rows}
          isDraft={isDraft}
          onMove={(id, direction) => {
            pending.current = {
              kind: "move",
              id,
              direction,
              index: placeOf(rows, id)?.index ?? -1,
            };
          }}
          onDelete={(id) => {
            pending.current = { kind: "delete", id };
          }}
        />
      )}
      {/* Present and empty from the first render: a polite region created with its text is often
          not announced. */}
      <p role="status" className="sr-only">
        {status}
      </p>
    </>
  );
}

/**
 * The primary of the page, or "Add to this event" under a life event: a native disclosure holding
 * one link per type whose form exists, so that it works without JavaScript. Escape closes it and
 * returns the focus, a press outside closes it (DESIGN 29).
 */
export function AddModificationMenu({
  items,
  event,
}: {
  items: readonly MenuItem[];
  /** The label of the life event the links add to. */
  event?: string;
}) {
  const t = useTranslations("simulations.editor");
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const isPageMenu = event === undefined;

  useEffect(() => {
    const closeOutside = ({ target }: PointerEvent) => {
      const details = detailsRef.current;
      if (details?.open && !details.contains(target instanceof Node ? target : null))
        details.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return (
    <details
      ref={detailsRef}
      className="group relative @min-[520px]:w-max"
      onKeyDown={(event) => {
        const details = detailsRef.current;
        if (event.key !== "Escape" || details === null || !details.open) return;
        details.open = false;
        details.querySelector("summary")?.focus();
      }}
      // Tab past the last link: the open surface would cover the focused controls under it.
      onBlur={({ currentTarget, relatedTarget }) => {
        if (relatedTarget !== null && !currentTarget.contains(relatedTarget))
          currentTarget.open = false;
      }}
    >
      {/* The focus target after a delete: only the menu of the page carries it. */}
      <summary
        id={isPageMenu ? "add-modification" : undefined}
        className={`${buttonClass(isPageMenu ? "primary" : "secondary")} w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
      >
        {isPageMenu ? (
          t("add")
        ) : (
          <>
            {t("addToEvent")}
            <span className="sr-only">{t("addToEventName", { label: event })}</span>
          </>
        )}
        <span
          aria-hidden="true"
          className="transition-transform [transition-duration:var(--motion-duration-enter)] group-open:rotate-180"
        >
          <Icon icon={CaretDown} />
        </span>
      </summary>
      <ul
        className={`absolute top-full left-0 z-10 mt-1.5 grid w-full gap-0.5 p-1.5 @min-[520px]:w-80 ${FLOATING_SURFACE_CLASS}`}
      >
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              // Next.js keeps the page hidden: it would come back with its menu open.
              onClick={() => {
                if (detailsRef.current !== null) detailsRef.current.open = false;
              }}
              // The description takes the full text tone on the hover fill, where muted is under 4.5:1.
              className="grid min-h-11 content-center gap-0.5 rounded-option px-3 py-2.5 hover-fine:bg-control-fill-hover hover-fine:[&>span:last-child]:text-text"
            >
              <span>{item.name}</span>
              <span className="text-caption text-text-muted">{item.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
