import { describe, expect, it } from "vitest";
import { Ofx } from "ofx-data-extractor";

import { ofxAccountRef } from "@/lib/ofx-account-ref";
import {
  type MatchableAccount,
  matchAccount,
  normalizeBankCode,
  readStatementIdentity,
  type StatementIdentity,
} from "@/lib/ofx-statement";

// Synthetic statements: no real bank data.
const HEADER = "OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\n\n";
const SIGNON = (fid?: string) =>
  `<SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS><DTSERVER>20261201000000[-3:BRT]<LANGUAGE>POR${
    fid ? `<FI><ORG>BANCO EXEMPLO<FID>${fid}</FI>` : ""
  }</SONRS></SIGNONMSGSRSV1>`;
const TXN =
  "<BANKTRANLIST><DTSTART>20261201000000[-3:BRT]<DTEND>20261201000000[-3:BRT]<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201120000[-3:BRT]<TRNAMT>-1.00<FITID>f1<MEMO>x</STMTTRN></BANKTRANLIST>";

function bankOfx(from: string, fid?: string): unknown {
  return new Ofx(
    `${HEADER}<OFX>${SIGNON(fid)}<BANKMSGSRSV1><STMTTRNRS><TRNUID>1<STMTRS><CURDEF>BRL<BANKACCTFROM>${from}</BANKACCTFROM>${TXN}</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`,
  ).getContent();
}

function cardOfx(acct: string, fid?: string): unknown {
  return new Ofx(
    `${HEADER}<OFX>${SIGNON(fid)}<CREDITCARDMSGSRSV1><CCSTMTTRNRS><TRNUID>1<CCSTMTRS><CURDEF>BRL<CCACCTFROM><ACCTID>${acct}</CCACCTFROM>${TXN}</CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`,
  ).getContent();
}

describe("normalizeBankCode", () => {
  it("pads and strips to the 3-digit COMPE code", () => {
    expect(normalizeBankCode("0260")).toBe("260");
    expect(normalizeBankCode("33")).toBe("033");
    expect(normalizeBankCode("341")).toBe("341");
  });

  it("rejects codes that are not all digits or do not fit 3 digits", () => {
    expect(normalizeBankCode("BB001")).toBeNull();
    expect(normalizeBankCode("9999")).toBeNull();
    expect(normalizeBankCode("0000")).toBeNull();
    expect(normalizeBankCode(null)).toBeNull();
  });
});

describe("readStatementIdentity", () => {
  it("reads a bank statement's bank, type, branch and account", () => {
    const id = readStatementIdentity(
      bankOfx(
        "<BANKID>0260<BRANCHID>0001<ACCTID>00000-1<ACCTTYPE>CHECKING",
        "260",
      ),
    );
    expect(id).toEqual({
      statement: "BANK",
      bankCode: "260",
      accountType: "CHECKING",
      branchId: "0001",
      acctId: "000001",
    });
  });

  it("falls back to the FI FID when there is no BANKID", () => {
    const id = readStatementIdentity(
      bankOfx("<ACCTID>00000-1<ACCTTYPE>SAVINGS", "0341"),
    );
    expect(id.bankCode).toBe("341");
    expect(id.accountType).toBe("SAVINGS");
  });

  it("reads a card statement, which often has no BANKID", () => {
    const id = readStatementIdentity(cardOfx("abc-0000", "260"));
    expect(id).toMatchObject({
      statement: "CREDIT_CARD",
      bankCode: "260",
      acctId: "ABC0000",
    });
  });

  it("leaves unknown parts null", () => {
    const id = readStatementIdentity(bankOfx("<ACCTTYPE>CHECKING"));
    expect(id.bankCode).toBeNull();
    expect(id.acctId).toBeNull();
  });
});

describe("ofxAccountRef", () => {
  const identity: StatementIdentity = {
    statement: "BANK",
    bankCode: "260",
    accountType: "CHECKING",
    branchId: "0001",
    acctId: "000001",
  };

  it("is a stable hex digest that does not contain the account number", () => {
    const ref = ofxAccountRef("user-1", identity);
    expect(ref).toMatch(/^[0-9a-f]{64}$/);
    expect(ofxAccountRef("user-1", identity)).toBe(ref);
    expect(ref).not.toContain("000001");
  });

  it("differs per user, statement type, branch and account type", () => {
    const ref = ofxAccountRef("user-1", identity);
    expect(ofxAccountRef("user-2", identity)).not.toBe(ref);
    expect(
      ofxAccountRef("user-1", { ...identity, statement: "CREDIT_CARD" }),
    ).not.toBe(ref);
    expect(ofxAccountRef("user-1", { ...identity, branchId: "0002" })).not.toBe(
      ref,
    );
    // Savings often has the same branch and number as checking.
    expect(
      ofxAccountRef("user-1", { ...identity, accountType: "SAVINGS" }),
    ).not.toBe(ref);
  });

  it("is null without an account number", () => {
    expect(ofxAccountRef("user-1", { ...identity, acctId: null })).toBeNull();
  });
});

describe("matchAccount", () => {
  const account = (
    id: string,
    kind: string | null,
    institutionCode: string | null,
    ofxAccountRef: string | null = null,
  ): MatchableAccount => ({ id, kind, institutionCode, ofxAccountRef });

  const nubankChecking = account("nu-conta", "CHECKING", "260");
  const nubankCard = account("nu-cartao", "CREDIT_CARD", "260");
  const itauChecking = account("itau", "CHECKING", "341");
  const cash = account("carteira", "CASH", null);
  const accounts = [nubankChecking, nubankCard, itauChecking, cash];

  const bank = (bankCode: string | null, accountType: "CHECKING" | "SAVINGS" | null = null): StatementIdentity => ({
    statement: "BANK",
    bankCode,
    accountType,
    branchId: null,
    acctId: "1",
  });
  const card = (bankCode: string | null): StatementIdentity => ({
    ...bank(bankCode),
    statement: "CREDIT_CARD",
  });

  it("separates the account from the card at the same bank", () => {
    expect(matchAccount(bank("260"), null, accounts)).toEqual({
      reason: "single",
      accountId: "nu-conta",
      candidateIds: ["nu-conta"],
    });
    expect(matchAccount(card("260"), null, accounts)).toEqual({
      reason: "single",
      accountId: "nu-cartao",
      candidateIds: ["nu-cartao"],
    });
  });

  it("never guesses between several accounts of the same type", () => {
    const second = account("nu-conta-2", "CHECKING", "260");
    expect(matchAccount(bank("260"), null, [...accounts, second])).toEqual({
      reason: "several",
      accountId: null,
      candidateIds: ["nu-conta", "nu-conta-2"],
    });
  });

  it("prefers the exact type when the file says savings", () => {
    const savings = account("nu-poupanca", "SAVINGS", "260");
    expect(
      matchAccount(bank("260", "SAVINGS"), null, [...accounts, savings]),
    ).toMatchObject({ reason: "single", accountId: "nu-poupanca" });
    // No savings account there: any checking or savings account fits.
    expect(matchAccount(bank("260", "SAVINGS"), null, accounts)).toMatchObject(
      { reason: "single", accountId: "nu-conta" },
    );
  });

  it("finds nothing for an unknown bank or a bank with no fitting account", () => {
    expect(matchAccount(bank(null), null, accounts)).toEqual({
      reason: "none",
      accountId: null,
      candidateIds: [],
    });
    expect(matchAccount(card("341"), null, accounts).reason).toBe("none");
  });

  it("uses the remembered account first, even when several fit", () => {
    const second = account("nu-conta-2", "CHECKING", "260", "ref-1");
    expect(
      matchAccount(bank("260"), "ref-1", [...accounts, second]),
    ).toEqual({
      reason: "remembered",
      accountId: "nu-conta-2",
      candidateIds: ["nu-conta-2"],
    });
  });

  it("ignores a ref no active account has", () => {
    // Archived accounts are not passed in, so their ref never matches.
    expect(matchAccount(bank("260"), "ref-gone", accounts).reason).toBe(
      "single",
    );
  });
});
