import { describe, expect, it } from "vitest";

import {
  readBankLabel,
  readTransferReference,
  transferReferenceOf,
} from "../../src/domain/bank-label";

describe("readBankLabel", () => {
  it.each([
    [
      "CARTE X1234 02/01 BOOKSHOP 4,25 EUR IRLANDE COMMERCE ELECTRONIQUE 100000000000011IOPD",
      "BOOKSHOP",
    ],
    ["CARTE X1234 02/01 GREEN GROCER COMMERCE ELECTRONIQUE 100000000000012IOPD", "GREEN GROCER"],
    ["CARTE X1234 02/01 SAM'S DINER 100000000000013IOPD", "SAM'S DINER"],
    ["CARTE X1234 02/01 CORNER SHOP  1234567 100000000000014IOPD", "CORNER SHOP"],
    ["CARTE X1234 02/01 MINIMART 0001", "MINIMART 0001"],
    ["CARTE X1234 TRANSF 02/01 Wallet**0000* 100000000000015IOPD", "Wallet**0000*"],
    [
      "CARTE X1234 REMBT 02/01 GREEN GROCER COMMERCE ELECTRONIQUE 100000000000016ILIC",
      "REMBT GREEN GROCER",
    ],
    [
      "CARTE X1234 RETRAIT DAB 02/01 12H00 CASH POINT 00000A00 100000000000017IOPD",
      "RETRAIT DAB CASH POINT",
    ],
  ])("keeps the merchant of the card payment %s", (raw, label) => {
    expect(readBankLabel(raw)).toEqual({ label, paymentMode: "card" });
  });

  it.each([
    [
      "PRELEVEMENT EUROPEEN 1000000007 DE: TRANSIT ID: FR00ZZZ000000 MOTIF: TRANSIT/0001",
      "TRANSIT",
    ],
    [
      "PRELEVEMENT EUROPEEN 1000000005 POUR CPTE DE:ACME INSURANCE ID: FR00ZZZ000000 MOTIF: X",
      "ACME INSURANCE",
    ],
    ["PRELEVEMENT EUROPEEN 1000000008 DE: GYM CLUB MANDAT ABC123", "GYM CLUB"],
  ])("keeps the creditor of the direct debit %s", (raw, label) => {
    expect(readBankLabel(raw)).toEqual({ label, paymentMode: "direct_debit" });
  });

  it.each([
    ["VIR RECU    1000000001S DE: ACME CORP MOTIF: SALARY 2026", "ACME CORP"],
    ["VIR INST RE 100000000002 DE: JANE DOE DATE: 02/01/2026 10:00 REF: gift", "JANE DOE"],
    [
      "000001 VIR EUROPEEN EMIS   LOGITEL POUR: M. JOHN DOE 02 01 SG 01234 CPT 00012345678 REF: 001",
      "M. JOHN DOE",
    ],
    ["000001 VIR PERM POUR: M OU MME DOE P. REF: 100000000003 MOTIF: monthly", "M OU MME DOE P."],
  ])("keeps the other party of the transfer %s", (raw, label) => {
    expect(readBankLabel(raw)).toEqual({ label, paymentMode: "transfer" });
  });

  it.each([
    [
      "FRAIS PAIEMENT HORS ZONE EURO CARTE X1234 02/01 100,00 EUR ETATS-UNIS D",
      "FRAIS PAIEMENT HORS ZONE EURO",
    ],
    ["FRAIS PRELEVEMENT IMPAYE DE 10,00 EUR DU 02/01/2026", "FRAIS PRELEVEMENT IMPAYE"],
    ["VRST GAB 02/01/26 10H00 000001 PARIS 00000001 JANE DOE CARTE XXXXXX111111111X", "VRST GAB"],
    ["REMISE CHEQUE 0000001 006 DE 2 CHQ 01234 0000001", "REMISE CHEQUE"],
  ])("keeps the kind of the bank operation %s", (raw, label) => {
    expect(readBankLabel(raw)).toEqual({ label, paymentMode: null });
  });

  it.each(["Groceries", "COTISATION MENSUELLE", "VIR SEPA JANE DOE", "CARTE CADEAU", "DE: JANE"])(
    "leaves a label it does not know as it is: %s",
    (raw) => {
      expect(readBankLabel(raw)).toBeNull();
    },
  );

  it("does not empty a label that is only a reference", () => {
    expect(readBankLabel("CARTE X1234 02/01 100000000000014IOPD")).toEqual({
      label: "100000000000014IOPD",
      paymentMode: "card",
    });
  });
});

describe("readTransferReference", () => {
  it.each([
    ["VIR RECU 1234567890123 DE: M. JEAN EXEMPLE MOTIF: EPARGNE", "1234567890123"],
    ["VIR INST RE 1234567890123 DE: M. JEAN EXEMPLE", "1234567890123"],
    [
      "000001 VIR EUROPEEN EMIS LOGITEL POUR: M. JEAN EXEMPLE 01 02 SG 00000 CPT 00000000000 REF: 1234567890123 MOTIF: EPARGNE",
      "1234567890123",
    ],
    ["  VIR  RECU    1234567890123  DE: M. JEAN EXEMPLE", "1234567890123"],
    ["000001 VIR PERM POUR: M. JEAN EXEMPLE  REF:  1234567890123", "1234567890123"],
    ["VIR RECU 123 DE: M. JEAN EXEMPLE", null],
    ["CARTE X0000 01/02 SHOP REF: 1234567890123", null],
    ["PRELEVEMENT EUROPEEN 1234567890 DE: ENERGIE REF: 1234567890123", null],
    ["Virement epargne", null],
  ])("reads the reference of %s", (text, reference) => {
    expect(readTransferReference(text)).toBe(reference);
  });
});

describe("transferReferenceOf", () => {
  const TEXT = "VIR RECU 1234567890123 DE: M. JEAN EXEMPLE";

  it.each([
    ["the description", { label: "M. JEAN EXEMPLE", description: TEXT }, "1234567890123"],
    ["the label without a description", { label: TEXT }, "1234567890123"],
    ["the label beside a note", { label: TEXT, description: "a note" }, "1234567890123"],
    ["neither", { label: "M. JEAN EXEMPLE", description: null }, null],
  ])("reads %s", (_name, movement, reference) => {
    expect(transferReferenceOf(movement)).toBe(reference);
  });
});
