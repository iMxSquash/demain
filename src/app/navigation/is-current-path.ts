import { LINK_ROUTE, TO_PAY_ROUTE } from "../planned/routes";

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Pages whose path sits under Planned but that belong to Calendar, since both are reached from the
// calendar header (DESIGN section 22, "Navigation", As built).
const OWNERS: readonly { path: string; href: string }[] = [
  { path: TO_PAY_ROUTE, href: "/calendar" },
  { path: LINK_ROUTE, href: "/calendar" },
];

/**
 * Whether the navigation item `href` is the current page: the item's own path or a page
 * under it, unless that page belongs to another item. Home ("/") matches only itself, since no
 * path starts with "//".
 */
export function isCurrentPath(pathname: string, href: string): boolean {
  const owner = OWNERS.find(({ path }) => isUnder(pathname, path));
  return owner === undefined ? isUnder(pathname, href) : owner.href === href;
}
