import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createErrorResponse, createSuccessResponse } from "@/lib/api/handlers";
import { requireAuth } from "@/lib/api/auth";
import {
  BadRequestAlertException,
  ConflictException,
  ForbiddenException,
  getPostgresErrorCode,
  PG_UNIQUE_VIOLATION,
} from "@/lib/api/errors";
import { createClient } from "@/lib/supabase/server";

const ENTITY = "appUserAccount";

const bodySchema = z.object({
  account_id: z.uuid(),
  /** The OFX import's account_ref: a SHA-256 hex digest. */
  account_ref: z.string().regex(/^[0-9a-f]{64}$/),
});

/**
 * Remembers which account an OFX statement belongs to, after the user picked
 * it and imported. The ref moves: any other account of the user that had it
 * loses it, so the next import of that statement picks this account.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const { userId } = await requireAuth();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = undefined;
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestAlertException(
        "Conta ou extrato inválido",
        ENTITY,
        "invalidrequest",
      );
    }
    const { account_id: accountId, account_ref: ref } = parsed.data;

    const supabase = await createClient();
    const { data: target, error: targetError } = await supabase
      .from("user_accounts")
      .select("id, deactivated_at")
      .eq("id", accountId)
      .eq("user_id", userId);
    if (targetError) throw targetError;
    const account = (target ?? [])[0] as
      | { id: string; deactivated_at: string | null }
      | undefined;
    if (!account) {
      throw new ForbiddenException("Conta não encontrada ou sem permissão");
    }
    // An archived account never matches, so don't move the link onto it.
    if (account.deactivated_at) {
      throw new ConflictException("Essa conta foi arquivada", "account_archived");
    }

    // Two steps, not one transaction: if the second fails, the old link is
    // gone and the next import simply asks again.

    const cleared = await supabase
      .from("user_accounts")
      .update({ ofx_account_ref: null })
      .eq("user_id", userId)
      .eq("ofx_account_ref", ref)
      .neq("id", accountId);
    if (cleared.error) throw cleared.error;

    const saved = await supabase
      .from("user_accounts")
      .update({ ofx_account_ref: ref })
      .eq("id", accountId)
      .eq("user_id", userId);
    if (saved.error) {
      if (getPostgresErrorCode(saved.error) === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(
          "Esse extrato já está ligado a outra conta",
          "ofx_ref_taken",
        );
      }
      throw saved.error;
    }

    return createSuccessResponse({ account_id: accountId }, 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
