// The 760 px threshold (DESIGN section 10) is written once here, so the form and its loading
// skeleton cannot drift. Tailwind needs complete class names in source: no interpolation.
/** The same threshold in pixels, for what a class cannot express (the keyboard of the amount field). */
export const WIDE_MIN_WIDTH = 760;
export const WIDE_HIDDEN_CLASS = "@min-[760px]:hidden";
export const WIDE_TWO_COLUMNS_CLASS = "@min-[760px]:grid-cols-2";
export const WIDE_FULL_WIDTH_CLASS = "@min-[760px]:col-span-2";
export const WIDE_DIVIDER_CLASS =
  "@min-[760px]:border-l @min-[760px]:border-divider @min-[760px]:pl-8";

/** The route of the flow, a page of its own that the top bar opens in a dialog (DESIGN section 27). */
export const ADD_TRANSACTION_PATH = "/transactions/new";
/** From this viewport the dialog holds the wide layout: 888 px leaves the 760 px of content. */
export const WIDE_DIALOG_QUERY = "(min-width: 888px)";
/**
 * The id of a field of the flow from its name. The dialog opens over any page, whose own form can
 * hold an `amount` or a `date`: a shared id would tie the flow's label to the field of the page.
 */
export const addFieldId = (name: string) => `add-${name}`;
