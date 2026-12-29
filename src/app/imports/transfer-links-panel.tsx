"use client";

import type { ReviewFile } from "./review-state";
import type { ReviewTransfer, TransferChoice } from "./transfer-links";

interface TransferLinksPanelProps {
  /** The files as they will be recorded. */
  files: readonly ReviewFile[];
  transfers: readonly ReviewTransfer[];
  receivingAccountId: number;
  accountNames: ReadonlyMap<number, string>;
  currency: string;
  isBusy: boolean;
  onChoose: (choices: readonly TransferChoice[]) => void;
}

/** The rows that are the other side of a movement of another account: linked, or left as they are. */
export function TransferLinksPanel(props: TransferLinksPanelProps) {
  void props;
  return null;
}
