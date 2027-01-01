import { generateKeyPairSync, verify } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findSupportedBank, type SupportedBank } from "../../src/domain/bank-registry";
import { BankSourceError, type BankSourceReason } from "../../src/domain/bank-source";
import {
  createEnableBankingSource,
  ENABLE_BANKING_CONTROL_PANEL_URL,
} from "../../src/ledger/enable-banking";

const NOW = new Date("2027-01-01T10:00:00.900Z");
const NOW_SECONDS = 1_798_797_600;
const APPLICATION_ID = "11111111-2222-4333-8444-555555555555";
const HOLDER = "MME CAMILLE EXEMPLE";
const IBAN = "FR7630003000000000000000097";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const societeGenerale = findSupportedBank("societe-generale") as SupportedBank;

const decode = (part: string | undefined): unknown =>
  JSON.parse(Buffer.from(part ?? "", "base64url").toString("utf8"));

describe("Enable Banking source", () => {
  const api = vi.fn<typeof fetch>();
  const source = createEnableBankingSource({
    credentials: { applicationId: APPLICATION_ID, privateKey },
    now: () => NOW,
  });

  beforeEach(() => {
    vi.stubGlobal("fetch", api);
    api.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const answer = (body: unknown, status = 200) =>
    api.mockResolvedValueOnce(Response.json(body, { status }));

  function requestAt(index: number) {
    const [url, init] = api.mock.calls[index] ?? [];
    return { url: new URL(url as string), init, headers: new Headers(init?.headers) };
  }

  const errorOf = async (call: Promise<unknown>): Promise<BankSourceError> => {
    const error = await call.then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(BankSourceError);
    return error as BankSourceError;
  };

  const startAuthorization = () =>
    source.startAuthorization({
      bank: societeGenerale,
      validUntil: new Date("2027-06-29T10:00:00Z"),
      state: "state-1",
      redirectUrl: "https://demain.example/bank/return",
      language: "fr",
    });

  it("gives the address of the control panel", () => {
    expect(ENABLE_BANKING_CONTROL_PANEL_URL).toBe("https://enablebanking.com/cp/applications");
  });

  describe("requests", () => {
    it("signs a token of five minutes that the public key verifies", async () => {
      answer({ environment: "PRODUCTION", active: true, redirect_urls: [] });

      await source.getApplication();

      const authorization = requestAt(0).headers.get("authorization") ?? "";
      expect(authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
      const [header, body, signature] = authorization.slice("Bearer ".length).split(".");
      expect(decode(header)).toEqual({ typ: "JWT", alg: "RS256", kid: APPLICATION_ID });
      expect(decode(body)).toEqual({
        iss: "enablebanking.com",
        aud: "api.enablebanking.com",
        iat: NOW_SECONDS,
        exp: NOW_SECONDS + 300,
      });
      expect(
        verify(
          "RSA-SHA256",
          Buffer.from(`${header}.${body}`),
          publicKey,
          Buffer.from(signature ?? "", "base64url"),
        ),
      ).toBe(true);
    });

    it("signs a new token for each request", async () => {
      const now = vi
        .fn<() => Date>()
        .mockReturnValueOnce(NOW)
        .mockReturnValueOnce(new Date(NOW.getTime() + 60_000));
      const ticking = createEnableBankingSource({
        credentials: { applicationId: APPLICATION_ID, privateKey },
        now,
      });
      answer({ transactions: [], continuation_key: "next" });
      answer({ transactions: [] });

      await ticking.fetchTransactions("uid-1", { from: "2026-12-01", isOld: false });

      const issuedAt = [0, 1].map((index) =>
        decode(requestAt(index).headers.get("authorization")?.split(".")[1]),
      );
      expect(issuedAt).toMatchObject([{ iat: NOW_SECONDS }, { iat: NOW_SECONDS + 60 }]);
    });

    it.each([
      {
        name: "getApplication",
        call: () => source.getApplication(),
        body: { environment: "PRODUCTION", active: true, redirect_urls: [] },
        method: "GET",
        url: "https://api.enablebanking.com/application",
      },
      {
        name: "findBank",
        call: () => source.findBank(societeGenerale),
        body: { aspsps: [] },
        method: "GET",
        url: "https://api.enablebanking.com/aspsps?country=FR&psu_type=personal&service=AIS",
      },
      {
        name: "startAuthorization",
        call: startAuthorization,
        body: { url: "https://enablebanking.com/start" },
        method: "POST",
        url: "https://api.enablebanking.com/auth",
        sent: {
          access: { valid_until: "2027-06-29T10:00:00.000Z", balances: true, transactions: true },
          aspsp: { name: "Société Générale", country: "FR" },
          state: "state-1",
          redirect_url: "https://demain.example/bank/return",
          psu_type: "personal",
          language: "fr",
        },
      },
      {
        name: "openSession",
        call: () => source.openSession("code-1"),
        body: { session_id: "s", access: { valid_until: "2027-06-29T10:00:00Z" }, accounts: [] },
        method: "POST",
        url: "https://api.enablebanking.com/sessions",
        sent: { code: "code-1" },
      },
      {
        name: "closeSession",
        call: () => source.closeSession("a/../b?c"),
        body: { message: "OK" },
        method: "DELETE",
        url: "https://api.enablebanking.com/sessions/a%2F..%2Fb%3Fc",
      },
      {
        name: "fetchTransactions",
        call: () => source.fetchTransactions("u/1", { from: "2026-12-01", isOld: false }),
        body: { transactions: [] },
        method: "GET",
        url: "https://api.enablebanking.com/accounts/u%2F1/transactions?date_from=2026-12-01",
      },
      {
        name: "fetchBookedBalance",
        call: () => source.fetchBookedBalance("u/1"),
        body: { balances: [] },
        method: "GET",
        url: "https://api.enablebanking.com/accounts/u%2F1/balances",
      },
    ])(
      "$name sends the right address and body, and no Psu header",
      async ({ call, body, method, url, sent }) => {
        answer(body);

        await call();

        expect(api).toHaveBeenCalledOnce();
        const { init, headers } = requestAt(0);
        expect(api.mock.calls[0]?.[0]).toBe(url);
        expect(init).toMatchObject({ method, cache: "no-store", redirect: "error" });
        expect([...headers.keys()].sort()).toEqual(
          ["accept", "authorization", ...(sent ? ["content-type"] : []), "user-agent"].sort(),
        );
        expect(headers.get("accept")).toBe("application/json");
        expect(headers.get("user-agent")).toBe("demain");
        if (sent) {
          expect(headers.get("content-type")).toBe("application/json");
          expect(JSON.parse(init?.body as string)).toEqual(sent);
        } else {
          expect(init?.body).toBeUndefined();
        }
      },
    );

    it("gives up after 30 seconds", async () => {
      const timeout = vi.spyOn(AbortSignal, "timeout");
      answer({ balances: [] });

      await source.fetchBookedBalance("uid-1");

      expect(timeout).toHaveBeenCalledExactlyOnceWith(30_000);
      expect(requestAt(0).init?.signal).toBe(timeout.mock.results[0]?.value);
      timeout.mockRestore();
    });
  });

  describe("application and bank", () => {
    it.each([
      ["PRODUCTION", true],
      ["SANDBOX", false],
    ])("reads an application in %s", async (environment, isProduction) => {
      answer({ environment, active: false, redirect_urls: ["https://demain.example/r"] });

      expect(await source.getApplication()).toEqual({
        isProduction,
        isActive: false,
        redirectUrls: ["https://demain.example/r"],
      });
    });

    it("finds the bank with the same name and country", async () => {
      const entry = { maximum_consent_validity: 1, required_psu_headers: [], beta: false };
      answer({
        aspsps: [
          { ...entry, name: "Société Générale", country: "BE" },
          { ...entry, name: "Société Générale Pro", country: "FR" },
          {
            name: "Société Générale",
            country: "FR",
            maximum_consent_validity: 15_552_000,
            required_psu_headers: ["Psu-Ip-Address"],
            beta: true,
          },
        ],
      });

      expect(await source.findBank(societeGenerale)).toEqual({
        maximumConsentSeconds: 15_552_000,
        requiredHeaders: ["Psu-Ip-Address"],
        isBeta: true,
      });
    });

    it("gives null for a bank that is not listed, and no header when none is given", async () => {
      answer({ aspsps: [] });
      expect(await source.findBank(societeGenerale)).toBeNull();

      answer({
        aspsps: [
          {
            name: "Société Générale",
            country: "FR",
            maximum_consent_validity: 1,
            required_psu_headers: null,
            beta: false,
          },
        ],
      });
      expect((await source.findBank(societeGenerale))?.requiredHeaders).toEqual([]);
    });
  });

  describe("start address", () => {
    it.each(["https://enablebanking.com/start?id=1", "https://tilisy.enablebanking.com/welcome"])(
      "accepts %s",
      async (url) => {
        answer({ url });

        expect(await startAuthorization()).toBe(url);
      },
    );

    it("gives back the address as it was checked", async () => {
      answer({ url: "https:enablebanking.com\\@evil.example/" });

      expect(await startAuthorization()).toBe("https://enablebanking.com/@evil.example/");
    });

    it.each([
      "https://enablebanking.com.evil.example",
      "https://evilenablebanking.com/",
      "https://enablebanking.com@evil.example/",
      "https://evil.example/enablebanking.com",
      "https://evil.example/#.enablebanking.com",
      "http://enablebanking.com/",
      "javascript://enablebanking.com/%0aalert(1)",
      "//enablebanking.com/",
      "",
    ])("refuses %j", async (url) => {
      answer({ url });

      expect((await errorOf(startAuthorization())).reason).toBe("invalidAnswer");
    });
  });

  describe("session", () => {
    const openWith = (accounts: unknown[]) => {
      answer({
        session_id: "session-1",
        access: { valid_until: "2027-06-29T10:00:00.000000+00:00" },
        accounts,
      });
      return source.openSession("code-1");
    };

    it("reads the accounts, and never the name of the holder", async () => {
      const session = await openWith([
        {
          identification_hash: "hash-1",
          uid: "uid-1",
          account_id: { iban: IBAN },
          name: HOLDER,
          product: "Compte Bancaire",
          details: "Compte courant",
          currency: "EUR",
        },
        {
          identification_hash: "hash-2",
          uid: null,
          account_id: null,
          name: HOLDER,
          product: null,
          details: "Livret",
          currency: "XXX",
        },
        { identification_hash: "hash-3", name: HOLDER },
      ]);

      expect(session).toEqual({
        sessionId: "session-1",
        validUntil: "2027-06-29T10:00:00.000000+00:00",
        accounts: [
          {
            identificationHash: "hash-1",
            uid: "uid-1",
            iban: IBAN,
            label: "Compte Bancaire",
            currency: "EUR",
          },
          {
            identificationHash: "hash-2",
            uid: null,
            iban: null,
            label: "Livret",
            currency: null,
          },
          { identificationHash: "hash-3", uid: null, iban: null, label: null, currency: null },
        ],
      });
      expect(JSON.stringify(session)).not.toContain(HOLDER);
    });

    it("closes with an answer that has no body", async () => {
      api.mockResolvedValueOnce(new Response(null, { status: 204 }));

      await expect(source.closeSession("session-1")).resolves.toBeUndefined();
    });
  });

  describe("transactions", () => {
    const debit = {
      entry_reference: "ref-1",
      transaction_id: "changes-each-time",
      transaction_amount: { amount: "12.50", currency: "EUR" },
      credit_debit_indicator: "DBIT",
      status: "BOOK",
      booking_date: "2026-12-24",
      remittance_information: ["CARTE X1234", "BOULANGERIE"],
      creditor: { name: "Boulangerie" },
      debtor: { name: HOLDER },
    };
    const fetchAll = (isOld = false) =>
      source.fetchTransactions("uid-1", { from: "2026-12-01", isOld });

    it("reads a debit, a credit and a pending row with little in it", async () => {
      answer({
        transactions: [
          debit,
          {
            ...debit,
            entry_reference: "ref-2",
            credit_debit_indicator: "CRDT",
            creditor: { name: HOLDER },
            debtor: { name: "Employeur" },
          },
          {
            transaction_id: "changes-each-time",
            transaction_amount: { amount: "3", currency: "USD" },
            credit_debit_indicator: "DBIT",
            status: "PDNG",
            booking_date: null,
            remittance_information: null,
            creditor: null,
          },
        ],
        continuation_key: null,
      });

      const transactions = await fetchAll();

      expect(transactions).toEqual([
        {
          bookingDate: "2026-12-24",
          amountText: "12.50",
          currency: "EUR",
          direction: "debit",
          isBooked: true,
          reference: "ref-1",
          labels: ["CARTE X1234", "BOULANGERIE"],
          counterparty: "Boulangerie",
        },
        {
          bookingDate: "2026-12-24",
          amountText: "12.50",
          currency: "EUR",
          direction: "credit",
          isBooked: true,
          reference: "ref-2",
          labels: ["CARTE X1234", "BOULANGERIE"],
          counterparty: "Employeur",
        },
        {
          bookingDate: null,
          amountText: "3",
          currency: "USD",
          direction: "debit",
          isBooked: false,
          reference: null,
          labels: [],
          counterparty: null,
        },
      ]);
      expect(JSON.stringify(transactions)).not.toContain(HOLDER);
    });

    it.each([
      ["-12.50", "a sign"],
      ["12,50", "a comma"],
      ["1e3", "an exponent"],
      ["", "nothing"],
    ])("refuses the amount %j (%s)", async (amount) => {
      answer({
        transactions: [{ ...debit, transaction_amount: { amount, currency: "EUR" } }],
      });

      expect((await errorOf(fetchAll())).reason).toBe("invalidAnswer");
    });

    it("follows the pages, an empty one included, with the same parameters", async () => {
      answer({ transactions: [debit], continuation_key: "a&b=1" });
      answer({ transactions: [], continuation_key: "key-2" });
      answer({ transactions: [{ ...debit, entry_reference: "ref-2" }] });

      const transactions = await fetchAll(true);

      expect(transactions.map(({ reference }) => reference)).toEqual(["ref-1", "ref-2"]);
      const same = { date_from: "2026-12-01", strategy: "longest" };
      expect(
        [0, 1, 2].map((index) => Object.fromEntries(requestAt(index).url.searchParams)),
      ).toEqual([
        same,
        { ...same, continuation_key: "a&b=1" },
        { ...same, continuation_key: "key-2" },
      ]);
    });

    it("asks for the longest history only for old rows", async () => {
      answer({ transactions: [] });
      await fetchAll(false);
      answer({ transactions: [] });
      await fetchAll(true);

      expect(requestAt(0).url.searchParams.has("strategy")).toBe(false);
      expect(requestAt(1).url.searchParams.get("strategy")).toBe("longest");
    });

    it("stops when a key comes twice, even if not in a row", async () => {
      for (const key of ["a", "b", "a"]) answer({ transactions: [], continuation_key: key });

      expect((await errorOf(fetchAll())).reason).toBe("invalidAnswer");
      expect(api).toHaveBeenCalledTimes(3);
    });

    it("accepts 100 pages, and stops when there are more", async () => {
      const pages = (count: number, isLast: boolean) => {
        for (let page = 1; page <= count; page++) {
          const key = isLast && page === count ? null : `key-${page}`;
          answer({ transactions: [debit], continuation_key: key });
        }
      };
      pages(100, true);
      expect(await fetchAll()).toHaveLength(100);

      api.mockReset();
      pages(100, false);
      expect((await errorOf(fetchAll())).reason).toBe("invalidAnswer");
      expect(api).toHaveBeenCalledTimes(100);
    });
  });

  describe("balance", () => {
    const balance = (type: string, amount: string, date?: string | null) => ({
      balance_type: type,
      balance_amount: { amount, currency: "EUR" },
      reference_date: date,
    });

    it.each([
      {
        name: "the first CLBD",
        balances: [
          balance("ITBD", "1.00"),
          balance("CLBD", "-2.00", "2026-12-31"),
          balance("CLBD", "3.00"),
        ],
        expected: { amountText: "-2.00", currency: "EUR", date: "2026-12-31" },
      },
      {
        name: "else the first ITBD",
        balances: [balance("CLAV", "1.00"), balance("ITBD", "2.00"), balance("ITBD", "3.00")],
        expected: { amountText: "2.00", currency: "EUR", date: null },
      },
      { name: "else null", balances: [balance("CLAV", "1.00")], expected: null },
    ])("is $name", async ({ balances, expected }) => {
      answer({ balances });

      expect(await source.fetchBookedBalance("uid-1")).toEqual(expected);
    });
  });

  describe("errors", () => {
    it.each<[string, number, BankSourceReason]>([
      ["EXPIRED_SESSION", 401, "consentEnded"],
      ["CLOSED_SESSION", 401, "consentEnded"],
      ["REVOKED_SESSION", 401, "consentEnded"],
      ["SESSION_DOES_NOT_EXIST", 404, "consentEnded"],
      ["ASPSP_RATE_LIMIT_EXCEEDED", 429, "rateLimited"],
      ["ASPSP_ERROR", 400, "bankUnavailable"],
      ["ASPSP_TIMEOUT", 408, "bankUnavailable"],
      ["ASPSP_PSU_ACTION_REQUIRED", 403, "actionRequired"],
      ["ASPSP_ACCOUNT_NOT_ACCESSIBLE", 403, "actionRequired"],
      ["NO_ACCOUNTS_ADDED", 422, "noAccount"],
      ["REDIRECT_URI_NOT_ALLOWED", 422, "redirectNotAllowed"],
      ["EXPIRED_AUTHORIZATION_CODE", 422, "codeRefused"],
      ["WRONG_AUTHORIZATION_CODE", 422, "codeRefused"],
      ["ALREADY_AUTHORIZED", 422, "codeRefused"],
      ["ACCESS_DENIED", 403, "cancelled"],
      ["UNAUTHORIZED_ACCESS", 400, "credentialsRefused"],
      ["SOMETHING_ELSE", 401, "credentialsRefused"],
      ["SOMETHING_ELSE", 403, "credentialsRefused"],
      ["SOMETHING_ELSE", 422, "bankUnavailable"],
      ["constructor", 500, "bankUnavailable"],
    ])("types %s with the status %i as %s", async (code, status, reason) => {
      answer({ error: code, message: `${HOLDER} ${IBAN}`, detail: { iban: IBAN } }, status);

      const error = await errorOf(source.fetchBookedBalance("uid-1"));

      expect(error.reason).toBe(reason);
      expect(error.message).toBe(`Bank source failed: ${reason}`);
      expect("cause" in error).toBe(false);
    });

    it("types a refused closing too", async () => {
      answer({ error: "CLOSED_SESSION" }, 401);

      expect((await errorOf(source.closeSession("session-1"))).reason).toBe("consentEnded");
    });

    it.each<[number, string, BankSourceReason]>([
      [502, "<html>Bad gateway</html>", "bankUnavailable"],
      [500, "null", "bankUnavailable"],
      [401, "", "credentialsRefused"],
      [200, "<html></html>", "invalidAnswer"],
      [200, "null", "invalidAnswer"],
      [200, '{"balances":"none"}', "invalidAnswer"],
      [200, `{"balances":[{"balance_type":"CLBD","name":"${HOLDER}"}]}`, "invalidAnswer"],
    ])("types the status %i with the body %j as %s", async (status, text, reason) => {
      api.mockResolvedValueOnce(new Response(text, { status }));

      const error = await errorOf(source.fetchBookedBalance("uid-1"));

      expect(error.message).toBe(`Bank source failed: ${reason}`);
      expect("cause" in error).toBe(false);
    });

    it.each([new TypeError(`failed ${IBAN}`), new DOMException("timed out", "TimeoutError")])(
      "types a failed request as unreachable (%s)",
      async (failure) => {
        api.mockRejectedValueOnce(failure);

        const error = await errorOf(source.getApplication());

        expect(error.message).toBe("Bank source failed: unreachable");
        expect("cause" in error).toBe(false);
      },
    );

    it("types an answer cut in the middle as unreachable", async () => {
      const body = new ReadableStream({
        start: (controller) => controller.error(new DOMException("timed out", "TimeoutError")),
      });
      api.mockResolvedValueOnce(new Response(body));

      expect((await errorOf(source.getApplication())).reason).toBe("unreachable");
    });
  });
});
