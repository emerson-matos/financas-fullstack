import { NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import {
  createErrorResponse,
  createPagedContent,
  createSuccessResponse,
} from "@/lib/api/handlers";
import { requireAuth } from "@/lib/api/auth";
import {
  BadRequestAlertException,
  ConflictException,
  getPostgresErrorCode,
  NotFoundException,
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
} from "@/lib/api/errors";
import {
  accountCreateSchema,
  accountUpdateSchema,
  clearBankForCash,
  clearCardFieldsUnlessCard,
} from "@/lib/schemas/account";
import { update, deleteById } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

// Initial category ID (from seed data)
const INITIAL_CATEGORY_ID = "00000000-0000-0000-0000-000000000000";

const ENTITY = "appUserAccount";

async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new BadRequestAlertException(
      "Corpo da requisição inválido",
      ENTITY,
      "invalidrequest",
    );
  }
}

function parseOrBadRequest<S extends z.ZodType>(
  schema: S,
  body: unknown,
): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestAlertException(
      result.error.issues[0]?.message ?? "Dados da conta inválidos",
      ENTITY,
      "invalidaccount",
    );
  }
  return result.data;
}

interface NameContext {
  kind?: string | null;
  institution_id?: string | null;
}

/**
 * Account names are unique per user, institution and type among active
 * accounts (uk_user_accounts_active_name). Say that plainly, without
 * mentioning a bank where there is none.
 */
function duplicateNameError(
  identification?: string | null,
  context: NameContext = {},
): ConflictException {
  const name = identification ?? "";
  let message: string;
  if (context.kind === "CASH") {
    message = `Você já tem uma carteira chamada "${name}". Use outro nome.`;
  } else if (context.institution_id === null) {
    message = `Você já tem uma conta ou cartão chamado "${name}" sem banco, com esse tipo. Use outro nome.`;
  } else {
    message = `Você já tem uma conta ou cartão chamado "${name}" nesse banco com esse tipo. Use outro nome.`;
  }
  return new ConflictException(message, "duplicate_account");
}

/**
 * The DB trigger rejects another user's private institution with a generic
 * error (a 500 here); check first through RLS and answer 400 instead.
 */
async function assertInstitutionUsable(
  supabase: Awaited<ReturnType<typeof createClient>>,
  institutionId: string | null | undefined,
): Promise<void> {
  if (!institutionId) return;
  const { data, error } = await supabase
    .from("institutions")
    .select("id")
    .eq("id", institutionId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new BadRequestAlertException(
      "Banco inválido",
      ENTITY,
      "invalidinstitution",
    );
  }
}

function rethrowDuplicate(
  error: unknown,
  identification?: string | null,
  context?: NameContext,
): never {
  if (getPostgresErrorCode(error) === PG_UNIQUE_VIOLATION) {
    throw duplicateNameError(identification, context);
  }
  throw error;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];
    const supabase = await createClient();

    const { searchParams } = new URL(request.url);

    if (id) {
      // Get account with calculated balances from view
      const { data: account, error } = await supabase
        .from("user_accounts_with_balance")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !account) {
        throw new NotFoundException(
          "Account not found",
          "appUserAccount",
          "notfound",
        );
      }

      return createSuccessResponse(account);
    }

    const page = Math.max(0, parseInt(searchParams.get("page") || "0") || 0);
    const size = Math.max(1, parseInt(searchParams.get("size") || "20") || 20);

    // Get accounts from view
    const {
      data: accounts,
      error,
      count,
    } = await supabase
      .from("user_accounts_with_balance")
      .select("*", { count: "exact" })
      .is("deactivated_at", null)
      .order("identification", { ascending: true })
      .range(page * size, (page + 1) * size - 1);

    if (error) throw error;

    return createSuccessResponse(
      createPagedContent(accounts, count, page, size),
    );
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const body = await readJsonBody(request);
    const supabase = await createClient();

    if (!body) {
      throw new BadRequestAlertException(
        "Request body is required",
        ENTITY,
        "invalidrequest",
      );
    }

    const { initial_amount, ...accountData } = clearBankForCash(
      clearCardFieldsUnlessCard(parseOrBadRequest(accountCreateSchema, body)),
    );

    await assertInstitutionUsable(supabase, accountData.institution_id);

    // Create the account
    const { data: account, error: accountError } = await supabase
      .from("user_accounts")
      .insert({
        ...accountData,
        currency: accountData.currency ?? "BRL",
        user_id: userId,
        created_by: userId,
      })
      .select()
      .single();

    if (accountError) {
      rethrowDuplicate(accountError, accountData.identification, {
        kind: accountData.kind,
        institution_id: accountData.institution_id ?? null,
      });
    }

    // If initial_amount is provided and not zero, create initial transaction
    if (initial_amount && initial_amount !== 0) {
      const signedAmount = initial_amount;
      const kind = initial_amount > 0 ? "CREDIT" : "DEBIT";

      const { error: txError } = await supabase.from("transactions").insert({
        account_id: account.id,
        category_id: INITIAL_CATEGORY_ID,
        amount: signedAmount,
        currency: account.currency || "BRL",
        name: "Saldo Inicial",
        description: "Saldo inicial da conta",
        kind,
        transacted_at: new Date().toISOString(),
        created_by: userId,
      });

      if (txError) {
        // Best effort: don't leave an account without its starting balance,
        // or the retry would hit the unique name. Not a real transaction;
        // an RPC would make this atomic.
        try {
          await deleteById("user_accounts", account.id);
        } catch (rollbackError) {
          console.error("[accounts] rollback after initial balance failed", rollbackError);
        }
        throw txError;
      }
    }

    // Refresh account data from view to get calculated balance
    const { data: refreshedAccount } = await supabase
      .from("user_accounts_with_balance")
      .select("*")
      .eq("id", account.id)
      .single();

    return createSuccessResponse(refreshedAccount || account, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    const { userId } = await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];

    if (!id) {
      throw new BadRequestAlertException(
        "Account ID is required",
        ENTITY,
        "idrequired",
      );
    }

    let data = clearBankForCash(
      clearCardFieldsUnlessCard(
        parseOrBadRequest(accountUpdateSchema, await readJsonBody(request)),
      ),
    );

    // A bank without a type: keep it only if the account isn't cash. With no
    // row (another user's account), leave it; the update then answers 404.
    if (data.institution_id && data.kind === undefined) {
      const { data: current, error: currentError } = await (
        await createClient()
      )
        .from("user_accounts")
        .select("kind")
        .eq("id", id)
        .maybeSingle();
      if (currentError) throw currentError;
      if (current?.kind === "CASH") data = { ...data, institution_id: null };
    }

    if (data.institution_id) {
      await assertInstitutionUsable(await createClient(), data.institution_id);
    }

    let account;
    try {
      account = await update("user_accounts", id, {
        ...data,
        // The table has last_modified_by; there is no updated_by column.
        last_modified_by: userId,
      });
    } catch (error) {
      rethrowDuplicate(error, data.identification, {
        kind: data.kind,
        institution_id: data.institution_id,
      });
    }

    return createSuccessResponse(account);
  } catch (error) {
    return createErrorResponse(error);
  }
}

export const PATCH = PUT;

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];

    if (!id) {
      throw new BadRequestAlertException(
        "Account ID is required",
        ENTITY,
        "idrequired",
      );
    }

    try {
      await deleteById("user_accounts", id);
    } catch (error) {
      if (getPostgresErrorCode(error) === PG_FOREIGN_KEY_VIOLATION) {
        throw new ConflictException(
          "Esta conta tem transações ou lançamentos recorrentes, por isso não pode ser excluída.",
          "account_has_transactions",
        );
      }
      throw error;
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return createErrorResponse(error);
  }
}
