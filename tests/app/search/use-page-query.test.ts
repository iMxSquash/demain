import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePageQuery, type PageQuery } from "../../../src/app/search/use-page-query";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
// React refuses an optimistic value set on the server, where this hook runs once.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useOptimistic: (value: unknown) => [value, () => {}],
}));

interface Values {
  q: string;
  account: string;
}

const pageHref = ({ q, account }: Values) => `/transactions?q=${q}&account=${account}`;

function pageQuery(values: Values): PageQuery<Values> {
  let query: PageQuery<Values> | undefined;
  function Page() {
    query = usePageQuery(values, pageHref);
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  return query!;
}

describe("usePageQuery", () => {
  beforeEach(() => {
    router.push.mockReset();
    router.replace.mockReset();
  });

  it("changes one value in place and keeps the others", () => {
    pageQuery({ q: "rent", account: "" }).apply({ account: "3" });

    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/transactions?q=rent&account=3", {
      scroll: false,
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("adds a step to the history for a link", () => {
    pageQuery({ q: "rent", account: "3" }).apply({ q: "" }, { push: true });

    expect(router.push).toHaveBeenCalledExactlyOnceWith("/transactions?q=&account=3", {
      scroll: false,
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("gives the address of other values without going there", () => {
    const query = pageQuery({ q: "rent", account: "3" });

    expect(query.hrefOf({ account: "4" })).toBe("/transactions?q=rent&account=4");
    expect(router.replace).not.toHaveBeenCalled();
  });
});
