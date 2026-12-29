import { describe, expect, it } from "vitest";

import {
  assertOverflowTargetAllowed,
  overflowChainHead,
  overflowChainAccounts,
  overflowChainProblem,
  overflowTargetsOf,
  routeAlongOverflowChain,
  withdrawAlongOverflowChain,
  type OverflowAccount,
} from "../../src/domain/overflow";

const LIVRET_A_ID = 1;
const LIVRET_JEUNE_ID = 2;
const CHECKING_ID = 3;

function account(
  overrides: Partial<OverflowAccount> & { id: number; kind?: string },
): OverflowAccount & { kind: string } {
  return {
    currency: "EUR",
    balance: 0,
    ceiling: null,
    overflowAccountId: null,
    archived: false,
    kind: "savings",
    ...overrides,
  };
}

describe("withdrawAlongOverflowChain", () => {
  const MAIN_ID = 1;
  const OVERFLOW_ID = 2;
  const LAST_ID = 3;
  const pair = (main: number, overflow: number) => [
    account({ id: MAIN_ID, balance: main, ceiling: 100_000, overflowAccountId: OVERFLOW_ID }),
    account({ id: OVERFLOW_ID, balance: overflow }),
  ];

  it.each([
    [100_000, 30_000, 20_000, [{ accountId: OVERFLOW_ID, amount: 20_000 }]],
    [
      100_000,
      30_000,
      50_000,
      [
        { accountId: OVERFLOW_ID, amount: 30_000 },
        { accountId: MAIN_ID, amount: 20_000 },
      ],
    ],
    [100_000, 0, 20_000, [{ accountId: MAIN_ID, amount: 20_000 }]],
    [10_000, -2_000, 15_000, [{ accountId: MAIN_ID, amount: 15_000 }]],
  ])(
    "with %i and %i, takes %i from the overflow account first",
    (main, overflow, amount, parts) => {
      expect(withdrawAlongOverflowChain(amount, MAIN_ID, pair(main, overflow))).toEqual(parts);
    },
  );

  it("goes up a chain of three accounts from its end", () => {
    const accounts = [
      account({ id: MAIN_ID, balance: 1_000, overflowAccountId: OVERFLOW_ID }),
      account({ id: OVERFLOW_ID, balance: 200, overflowAccountId: LAST_ID }),
      account({ id: LAST_ID, balance: 100 }),
    ];

    expect(withdrawAlongOverflowChain(500, MAIN_ID, accounts)).toEqual([
      { accountId: LAST_ID, amount: 100 },
      { accountId: OVERFLOW_ID, amount: 200 },
      { accountId: MAIN_ID, amount: 200 },
    ]);
  });

  it("takes everything from the account chosen when it has no overflow account", () => {
    expect(withdrawAlongOverflowChain(500, OVERFLOW_ID, pair(0, 100))).toEqual([
      { accountId: OVERFLOW_ID, amount: 500 },
    ]);
  });

  it.each([
    ["loops", { overflowAccountId: MAIN_ID }],
    ["reaches an archived account", { archived: true }],
    ["changes currency", { currency: "USD" }],
  ])("takes everything from the account chosen when the chain %s", (_name, broken) => {
    const [main, overflow] = pair(1_000, 1_000);

    expect(withdrawAlongOverflowChain(500, MAIN_ID, [main!, { ...overflow!, ...broken }])).toEqual([
      { accountId: MAIN_ID, amount: 500 },
    ]);
  });

  it("refuses an unknown account and an amount that is not a positive integer", () => {
    expect(() => withdrawAlongOverflowChain(500, 99, pair(0, 0))).toThrow("Unknown account 99");
    expect(() => withdrawAlongOverflowChain(-1, MAIN_ID, pair(0, 0))).toThrow(RangeError);
    expect(() => withdrawAlongOverflowChain(1.5, MAIN_ID, pair(0, 0))).toThrow(RangeError);
  });
});

describe("overflowChainHead", () => {
  it("goes up to the account the chain starts from", () => {
    const accounts = [
      account({ id: 1, overflowAccountId: 2 }),
      account({ id: 2, overflowAccountId: 3 }),
      account({ id: 3 }),
    ];

    expect([1, 2, 3].map((id) => overflowChainHead(id, accounts))).toEqual([1, 1, 1]);
  });

  it("stops where two accounts share an overflow account, ignores archived ones and survives a loop", () => {
    const shared = [
      account({ id: 1, overflowAccountId: 3 }),
      account({ id: 2, overflowAccountId: 3 }),
      account({ id: 3 }),
    ];
    const archived = [account({ id: 1, overflowAccountId: 3, archived: true }), account({ id: 3 })];
    const loop = [
      account({ id: 1, overflowAccountId: 2 }),
      account({ id: 2, overflowAccountId: 1 }),
    ];

    expect(overflowChainHead(3, shared)).toBe(3);
    expect(overflowChainHead(3, archived)).toBe(3);
    expect(overflowChainHead(2, loop)).toBe(2);
  });
});

describe("routeAlongOverflowChain", () => {
  it("splits a transfer between a nearly full account and its overflow account", () => {
    const accounts = [
      account({
        id: LIVRET_JEUNE_ID,
        balance: 155_000,
        ceiling: 160_000,
        overflowAccountId: LIVRET_A_ID,
      }),
      account({ id: LIVRET_A_ID, balance: 1_000_000 }),
    ];

    const result = routeAlongOverflowChain(20_000, LIVRET_JEUNE_ID, accounts);

    expect(result).toEqual({
      status: "ok",
      placements: [
        { accountId: LIVRET_JEUNE_ID, amount: 5_000 },
        { accountId: LIVRET_A_ID, amount: 15_000 },
      ],
      unplaced: 0,
      stoppedAt: LIVRET_A_ID,
    });
  });

  it("leaves in the source account what fits nowhere along the chain", () => {
    const accounts = [
      account({
        id: LIVRET_JEUNE_ID,
        balance: 155_000,
        ceiling: 160_000,
        overflowAccountId: LIVRET_A_ID,
      }),
      account({ id: LIVRET_A_ID, balance: 2_290_000, ceiling: 2_295_000 }),
    ];

    const result = routeAlongOverflowChain(20_000, LIVRET_JEUNE_ID, accounts);

    expect(result).toEqual({
      status: "ok",
      placements: [
        { accountId: LIVRET_JEUNE_ID, amount: 5_000 },
        { accountId: LIVRET_A_ID, amount: 5_000 },
      ],
      unplaced: 10_000,
      stoppedAt: LIVRET_A_ID,
    });
  });

  it("stops at the last account of a chain of three, even when a ceiling is hit earlier", () => {
    const accounts = [
      account({ id: CHECKING_ID, balance: 0, ceiling: 1_000, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, balance: 0, ceiling: 1_000, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID, balance: 0, ceiling: 1_000 }),
    ];

    const result = routeAlongOverflowChain(3_500, CHECKING_ID, accounts);

    expect(result).toMatchObject({ status: "ok", unplaced: 500, stoppedAt: LIVRET_A_ID });
  });

  it("stops at the destination when it has no overflow account", () => {
    const result = routeAlongOverflowChain(100, LIVRET_A_ID, [account({ id: LIVRET_A_ID })]);

    expect(result).toMatchObject({ status: "ok", stoppedAt: LIVRET_A_ID });
  });

  it("reports a corrupted chain that loops and places nothing", () => {
    const accounts = [
      account({ id: LIVRET_A_ID, ceiling: 1_000, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, ceiling: 1_000, overflowAccountId: LIVRET_A_ID }),
    ];

    const result = routeAlongOverflowChain(5_000, LIVRET_A_ID, accounts);

    expect(result).toEqual({ status: "invalid", reason: "cycle" });
  });

  it("reports a loop even when the amount fits before it is reached", () => {
    const accounts = [
      account({ id: LIVRET_A_ID, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    const result = routeAlongOverflowChain(5_000, LIVRET_A_ID, accounts);

    expect(result).toEqual({ status: "invalid", reason: "cycle" });
  });
});

describe("routeAlongOverflowChain input", () => {
  const accounts = [account({ id: LIVRET_A_ID })];

  it("places nothing for a zero amount", () => {
    expect(routeAlongOverflowChain(0, LIVRET_A_ID, accounts)).toEqual({
      status: "ok",
      placements: [],
      unplaced: 0,
      stoppedAt: LIVRET_A_ID,
    });
  });

  it.each([-1, 12.5, Number.NaN])("rejects the amount %s", (amount) => {
    expect(() => routeAlongOverflowChain(amount, LIVRET_A_ID, accounts)).toThrow(RangeError);
  });

  it("rejects an unknown destination instead of reporting everything unplaced", () => {
    expect(() => routeAlongOverflowChain(100, 99, accounts)).toThrow(/unknown account/i);
  });
});

describe("assertOverflowTargetAllowed", () => {
  const candidate = (id: number | null, currency = "EUR") => ({ id, currency });
  const expectRefused = (fn: () => void) =>
    expect(fn).toThrow(
      expect.objectContaining({
        name: "AccountValidationError",
        field: "overflowAccountId",
      }),
    );

  it("accepts an active account of the same currency", () => {
    const accounts = [account({ id: LIVRET_JEUNE_ID }), account({ id: LIVRET_A_ID })];

    expect(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), LIVRET_A_ID, accounts),
    ).not.toThrow();
  });

  it("refuses an account that overflows to itself", () => {
    const accounts = [account({ id: LIVRET_A_ID })];

    expectRefused(() => assertOverflowTargetAllowed(candidate(LIVRET_A_ID), LIVRET_A_ID, accounts));
  });

  it("refuses a target that overflows back to the account", () => {
    const accounts = [
      account({ id: LIVRET_A_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_A_ID), LIVRET_JEUNE_ID, accounts),
    );
  });

  it("refuses a longer loop through several accounts", () => {
    const accounts = [
      account({ id: LIVRET_A_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: CHECKING_ID }),
      account({ id: CHECKING_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_A_ID), LIVRET_JEUNE_ID, accounts),
    );
  });

  it("refuses a target in another currency", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_A_ID, currency: "USD" }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), LIVRET_A_ID, accounts),
    );
  });

  it("checks the currency typed for an account that does not exist yet", () => {
    const accounts = [account({ id: LIVRET_A_ID, currency: "EUR" })];

    expectRefused(() => assertOverflowTargetAllowed(candidate(null, "USD"), LIVRET_A_ID, accounts));
    expect(() =>
      assertOverflowTargetAllowed(candidate(null, "EUR"), LIVRET_A_ID, accounts),
    ).not.toThrow();
  });

  it("refuses an archived target", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_A_ID, archived: true }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), LIVRET_A_ID, accounts),
    );
  });

  it("refuses a checking account as target", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID }),
      account({ id: CHECKING_ID, kind: "checking" }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), CHECKING_ID, accounts),
    );
  });

  it("refuses an archived savings account as target", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_A_ID, kind: "savings", archived: true }),
    ];

    expectRefused(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), LIVRET_A_ID, accounts),
    );
  });

  it("refuses an unknown target", () => {
    const accounts = [account({ id: LIVRET_JEUNE_ID })];

    expectRefused(() => assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), 99, accounts));
  });

  it("terminates on stored data that already contains a loop elsewhere", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_A_ID, overflowAccountId: CHECKING_ID }),
      account({ id: CHECKING_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expect(() =>
      assertOverflowTargetAllowed(candidate(LIVRET_JEUNE_ID), LIVRET_A_ID, accounts),
    ).not.toThrow();
  });
});

describe("overflowTargetsOf", () => {
  it("keeps only the active savings accounts", () => {
    const accounts = [
      account({ id: 1 }),
      account({ id: 2, kind: "checking" }),
      account({ id: 3, kind: "other" }),
      account({ id: 4, archived: true }),
    ];

    expect(overflowTargetsOf(accounts).map(({ id }) => id)).toEqual([1]);
  });
});

describe("overflowChainProblem", () => {
  it("returns null for a sound chain", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID }),
    ];

    expect(overflowChainProblem(LIVRET_JEUNE_ID, accounts)).toBeNull();
  });

  it("returns null for an account without overflow account", () => {
    expect(overflowChainProblem(LIVRET_A_ID, [account({ id: LIVRET_A_ID })])).toBeNull();
  });

  it("returns null for an unknown start account", () => {
    expect(overflowChainProblem(99, [account({ id: LIVRET_A_ID })])).toBeNull();
  });

  it("reports a cycle through two accounts", () => {
    const accounts = [
      account({ id: LIVRET_A_ID, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expect(overflowChainProblem(LIVRET_A_ID, accounts)).toBe("cycle");
  });

  it("reports an account that overflows to itself", () => {
    const accounts = [account({ id: LIVRET_A_ID, overflowAccountId: LIVRET_A_ID })];

    expect(overflowChainProblem(LIVRET_A_ID, accounts)).toBe("cycle");
  });

  it("reports a link to an account of another currency", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID, currency: "USD" }),
    ];

    expect(overflowChainProblem(LIVRET_JEUNE_ID, accounts)).toBe("currency");
  });

  it("reports a link to an archived account", () => {
    const accounts = [
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID, archived: true }),
    ];

    expect(overflowChainProblem(LIVRET_JEUNE_ID, accounts)).toBe("archived");
  });

  it("terminates and reports a cycle reachable from a start that is not in the loop", () => {
    const accounts = [
      account({ id: CHECKING_ID, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expect(overflowChainProblem(CHECKING_ID, accounts)).toBe("cycle");
  });
});

describe("overflowChainAccounts", () => {
  it("lists the start account then each overflow account in order", () => {
    const accounts = [
      account({ id: LIVRET_A_ID }),
      account({ id: CHECKING_ID, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expect(overflowChainAccounts(CHECKING_ID, accounts)).toEqual([
      CHECKING_ID,
      LIVRET_JEUNE_ID,
      LIVRET_A_ID,
    ]);
  });

  it("returns null for a cycle", () => {
    const accounts = [
      account({ id: CHECKING_ID, overflowAccountId: LIVRET_A_ID }),
      account({ id: LIVRET_A_ID, overflowAccountId: LIVRET_JEUNE_ID }),
      account({ id: LIVRET_JEUNE_ID, overflowAccountId: LIVRET_A_ID }),
    ];

    expect(overflowChainAccounts(CHECKING_ID, accounts)).toBeNull();
  });

  it("returns an empty chain for an unknown start account", () => {
    expect(overflowChainAccounts(99, [account({ id: LIVRET_A_ID })])).toEqual([]);
  });
});
