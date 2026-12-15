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

import { Amount } from "../../src/components/amount";
import { loadMessages } from "../../src/i18n/message-files";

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
  const resolved = await resolve(page, [Link, Amount, ...clientComponents]);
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
