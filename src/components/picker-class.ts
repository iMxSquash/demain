import { CONTROL_CLASS } from "../app/form-field";

// Shared by Select and DatePicker (DESIGN.md section 25, "Select list", "Date picker" and "Floating surface").

/** The closed picker: a field with its value on the left and its icon on the right. */
export const PICKER_TRIGGER_CLASS = `${CONTROL_CLASS} flex cursor-pointer items-center justify-between gap-3 text-left`;
/** A floating layer, toasts included: solid, so that its text keeps its contrast over anything, and without shadow. */
export const FLOATING_SURFACE_CLASS =
  "rounded-control border border-border-glass bg-surface-float text-text";
/** The open layer. */
export const PICKER_PANEL_CLASS = `m-0 inset-auto overflow-visible ${FLOATING_SURFACE_CLASS}`;
