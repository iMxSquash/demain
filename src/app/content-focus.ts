/** The content of the page, under the navigation: the target of the skip link. */
export const CONTENT_ID = "content";

/**
 * For a control that leaves the page with the focus, such as the button of an empty state once the
 * first item is there: the focus goes to the content instead of the body (WCAG 2.4.3).
 */
export function focusContentIfLost(): void {
  // After the removal, and after whatever replaces the control has asked for the focus.
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) return;
    document.getElementById(CONTENT_ID)?.focus({ preventScroll: true });
  });
}
