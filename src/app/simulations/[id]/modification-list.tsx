"use client";

import { ArrowDown, ArrowUp, CaretDown, PencilSimple, Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button, buttonClass } from "../../../components/button";
import { Icon } from "../../../components/icon";
import { Notice } from "../../../components/notice";
import { roundButtonClass } from "../../../components/round-button";
import { Modal } from "../../modal";
import { IconButton, KeepItButton } from "../scenario-controls";
import { deleteModificationAction, moveModificationAction } from "./modification-actions";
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
    <div className="mt-2 flex flex-wrap gap-1 @min-[640px]:mt-0">
      {row.addItems === null ? null : (
        <AddModificationMenu items={row.addItems} event={row.label} />
      )}
      {/* The icons stay together, in columns, when the menu takes a line of its own. */}
      <span className="flex gap-1">
        {isFirst ? <Slot /> : <MoveButton row={row} direction="up" onMove={onMove} />}
        {isLast ? <Slot /> : <MoveButton row={row} direction="down" onMove={onMove} />}
        {row.editHref === null ? (
          <Slot />
        ) : (
          <Link
            href={row.editHref}
            aria-label={t("edit", { label: row.label })}
            className={roundButtonClass("plain")}
          >
            <Icon icon={PencilSimple} />
          </Link>
        )}
        <IconButton
          type="button"
          icon={Trash}
          tone="negative"
          label={t("delete", { label: row.label })}
          onClick={() => setIsDeleteOpen(true)}
        />
      </span>
      <Modal isOpen={isDeleteOpen} onClose={close} title={t("deleteTitle", { label: row.label })}>
        <form action={deleteModificationAction.bind(null, row.id)} className="flex flex-col gap-4">
          <p>{row.deleteMessage}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <KeepItButton onClick={close} />
            <Button
              type="submit"
              variant="destructive"
              onClick={() => {
                onDelete(row.id);
                close();
              }}
            >
              {simulations("delete")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Row({ row, isDraft, isFirst, isLast, onMove, onDelete }: RowProps) {
  const t = useTranslations("simulations.editor");

  return (
    <li className="border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="@min-[640px]:grid @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:gap-x-4">
        <div className="min-w-0">
          <p>
            <span className="font-medium">{row.label}</span>{" "}
            <span className="text-text-muted">{row.typeText}</span>
          </p>
          {row.summary === null ? null : (
            <p className="text-caption text-text-muted">{row.summary}</p>
          )}
          {isDraft
            ? row.problems.map((problem) => (
                <Notice key={problem} label={t("problemLabel")} className="mt-2">
                  {problem} {t("problemEffect")}
                </Notice>
              ))
            : null}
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
      {row.children.length === 0 ? null : (
        <Rows
          rows={row.children}
          isDraft={isDraft}
          onMove={onMove}
          onDelete={onDelete}
          className="mt-3 border-l border-divider pl-4 @min-[640px]:ml-0 @min-[640px]:pl-6"
        />
      )}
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
      if (place === null) document.querySelector<HTMLElement>("#add-modification")?.focus();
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
      <Rows
        rows={rows}
        isDraft={isDraft}
        onMove={(id, direction) => {
          pending.current = { kind: "move", id, direction, index: placeOf(rows, id)?.index ?? -1 };
        }}
        onDelete={(id) => {
          pending.current = { kind: "delete", id };
        }}
      />
      {/* Present and empty from the first render: a polite region created with its text is often
          not announced. */}
      <p role="status" className="sr-only">
        {status}
      </p>
    </>
  );
}

/**
 * The primary of the page, or "Add to this event" in the row of a life event: a native disclosure
 * holding one link per type whose form exists, so that it works without JavaScript; Escape closes
 * it and returns the focus (DESIGN 19).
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

  return (
    <details
      ref={detailsRef}
      className={isPageMenu ? "relative mt-4" : "relative w-full @min-[640px]:w-auto"}
      onKeyDown={(event) => {
        const details = detailsRef.current;
        if (event.key !== "Escape" || details === null || !details.open) return;
        details.open = false;
        details.querySelector("summary")?.focus();
      }}
    >
      {/* The focus target after a delete: only the menu of the page carries it. */}
      <summary
        id={isPageMenu ? "add-modification" : undefined}
        className={`${buttonClass(isPageMenu ? "primary" : "secondary")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
      >
        {isPageMenu ? (
          t("add")
        ) : (
          <>
            {t("addToEvent")}
            <span className="sr-only">{t("addToEventName", { label: event })}</span>
          </>
        )}
        <Icon icon={CaretDown} />
      </summary>
      <ul
        // On the right of the button of an event once the actions sit on the right of the row.
        className={`absolute left-0 z-10 mt-1.5 w-full rounded-control border border-divider bg-surface p-1.5 shadow-overlay @min-[640px]:w-80 ${
          isPageMenu ? "" : "@min-[640px]:right-0 @min-[640px]:left-auto"
        }`}
      >
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex min-h-11 flex-col justify-center rounded-control px-3 py-2 hover:bg-control"
            >
              <span className="font-medium">{item.name}</span>
              <span className="text-caption text-text-muted">{item.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
