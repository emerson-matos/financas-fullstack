import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-123" })),
}));

function ofxWith(...dtPosted: string[]): string {
  const transactions = dtPosted
    .map(
      (dt, i) => `<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>${dt}
<TRNAMT>-10.00
<FITID>${i + 1}
<MEMO>Compra ${i + 1}
</STMTTRN>`,
    )
    .join("\n");

  return `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1
<STMTRS>
<CURDEF>BRL
<BANKTRANLIST>
<DTSTART>20261101000000[-3:BRT]
<DTEND>20261231000000[-3:BRT]
${transactions}
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;
}

async function importOfx(content: string) {
  const request = new NextRequest("http://localhost/api/transactions/import", {
    method: "POST",
    body: JSON.stringify({ file_content: content, account_id: "acc-1" }),
  });
  const response = await POST(request);
  const body = await response.json();
  return body.data;
}

describe("POST /api/transactions/import", () => {
  it("stores each OFX posting day as the start of that day in São Paulo", async () => {
    const result = await importOfx(
      ofxWith(
        "20261201000000[-3:BRT]",
        "20261130233000[-3:BRT]",
        "20261231",
      ),
    );

    expect(result.errors).toEqual([]);
    expect(
      result.transactions.map((t: { transacted_at: string }) => t.transacted_at),
    ).toEqual([
      "2026-12-01T00:00:00-03:00",
      "2026-11-30T00:00:00-03:00",
      "2026-12-31T00:00:00-03:00",
    ]);
    // 03:00 UTC, not UTC midnight (21:00 the previous day in São Paulo).
    expect(new Date(result.transactions[0].transacted_at).toISOString()).toBe(
      "2026-12-01T03:00:00.000Z",
    );
  });

  it("reports impossible posting dates instead of rolling them over", async () => {
    const result = await importOfx(ofxWith("20260230"));

    expect(result.transactions).toEqual([]);
    expect(result.errors[0]).toContain("Invalid date values: 2026-02-30");
  });
});
