import { monthOf } from "../../domain/synthesis";

/** The selected day of a month: the remembered one when it is in it, else today, else the first. */
export function dayShownIn(month: string, today: string, remembered: string | null): string {
  if (remembered !== null && monthOf(remembered) === month) return remembered;
  return monthOf(today) === month ? today : `${month}-01`;
}
