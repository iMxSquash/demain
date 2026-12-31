import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import {
  createElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AccountForm } from "../../src/app/accounts/account-form";
import { AddDialog } from "../../src/app/add-dialog";
import { SectionLink } from "../../src/app/navigation/section-link";
import { PlannedItemForm } from "../../src/app/planned/planned-item-form";
import { Amount } from "../../src/components/amount";
import { loadMessages } from "../../src/i18n/message-files";

// The empty state of any page can hold them, in its closed dialog.
const ADD_FORMS = [AccountForm, PlannedItemForm];

type AnyComponent = (props: Record<string, unknown>) => ReactNode | Promise<ReactNode>;

/** Server components are async: resolve them down to plain elements before rendering to a string. */
async function resolve(node: ReactNode, clientComponents: readonly unknown[]): Promise<ReactNode> {
  if (Array.isArray(node))
    return Promise.all(node.map((child) => resolve(child, clientComponents)));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (typeof element.type === "function" && !clientComponents.includes(element.type)) {
    return resolve(await (element.type as AnyComponent)(element.props), clientComponents);
  }
  const children = element.props.children;
  if (children === undefined) return element;
  const resolved = await resolve(children, clientComponents);
  // Spread, so React reads the children as written and asks no key of them.
  return createElement(
    element.type,
    { ...element.props, key: element.key },
    ...(Array.isArray(resolved) ? resolved : [resolved]),
  );
}

/**
 * The markup of a page. A client component with hooks cannot be called as a function: name it in
 * `clientComponents`, React renders it.
 */
export async function renderPage(
  page: ReactNode,
  clientComponents: readonly unknown[] = [],
  locale: "en" | "fr" = "en",
): Promise<string> {
  const resolved = await resolve(page, [
    Link,
    SectionLink,
    Amount,
    AddDialog,
    ...ADD_FORMS,
    ...clientComponents,
  ]);
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, timeZone: "UTC", messages: loadMessages(locale) } as ComponentProps<
        typeof NextIntlClientProvider
      >,
      resolved,
    ),
  );
}

/**
 * The text of a markup: what follows each tag. It splits instead of stripping with a pattern, which
 * is not a sanitizer and would only be flagged as one.
 */
export function textOf(markup: string): string {
  return markup
    .split("<")
    .map((chunk) => chunk.slice(chunk.indexOf(">") + 1))
    .join("");
}

/** The label of each control that has a name, read through the `for` of the label. */
export function labelsByName(html: string): Record<string, string> {
  const names = new Map<string, string>();
  for (const [tag] of html.matchAll(/<(?:input|select|textarea)[^>]*>/g)) {
    const id = / id="([^"]+)"/.exec(tag)?.[1];
    const name = / name="([^"]+)"/.exec(tag)?.[1];
    if (id !== undefined && name !== undefined) names.set(id, name);
  }
  const labelled = [...html.matchAll(/<label[^>]*for="([^"]+)"[^>]*>([^<]*)/g)];
  return Object.fromEntries(labelled.map(([, id, text]) => [names.get(id!) ?? id, text]));
}
