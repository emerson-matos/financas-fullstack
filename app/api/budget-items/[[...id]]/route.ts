import { NextRequest, NextResponse } from "next/server";
import { createErrorResponse, createSuccessResponse } from "@/lib/api/handlers";
import { requireAuth } from "@/lib/api/auth";
import { BadRequestAlertException, NotFoundException } from "@/lib/api/errors";
import { findById, create, update, deleteById } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

// Columns the list can be sorted by. Anything else falls back to "id" instead
// of reaching PostgREST as an unknown column (which would be a 500).
const SORTABLE_COLUMNS = new Set([
  "id",
  "budget_id",
  "category_id",
  "amount",
  "created_at",
  "updated_at",
]);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    const { userId } = await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];

    const { searchParams } = new URL(request.url);

    if (id) {
      const data = await findById("budget_items", id);
      if (!data) {
        throw new NotFoundException(
          "Budget Item not found",
          "appBudgetItem",
          "notfound",
        );
      }
      return createSuccessResponse(data);
    }

    const page = Math.max(parseInt(searchParams.get("page") || "0") || 0, 0);
    const size = Math.min(
      Math.max(parseInt(searchParams.get("size") || "20") || 20, 1),
      100,
    );
    const [sortParam, orderParam] = (searchParams.get("sort") || "id").split(
      ",",
    );
    const sortField = SORTABLE_COLUMNS.has(sortParam) ? sortParam : "id";
    const ascending = orderParam?.toLowerCase() !== "desc";
    const budgetId = searchParams.get("budget_id");

    // budget_items has no user_id: ownership comes from the parent budget.
    // RLS already limits rows to the caller's active budgets; the inner join
    // filters on the owner explicitly as well. `budgets!inner()` joins
    // without adding budget columns to the response.
    const supabase = await createClient();
    let query = supabase
      .from("budget_items")
      .select("*, budgets!inner()", { count: "exact" })
      .eq("budgets.user_id", userId)
      .is("budgets.deactivated_at", null);

    if (budgetId) query = query.eq("budget_id", budgetId);

    const { data, error, count } = await query
      .order(sortField, { ascending })
      .range(page * size, page * size + size - 1);

    if (error) throw error;

    const totalElements = count ?? 0;
    const totalPages = Math.ceil(totalElements / size);

    // Same page shape paginate() returned before.
    return createSuccessResponse({
      content: data ?? [],
      totalElements,
      totalPages,
      currentPage: page,
      pageSize: size,
      hasNext: page < totalPages - 1,
      hasPrevious: page > 0,
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const body = await request.json();

    if (!body) {
      throw new BadRequestAlertException(
        "Request body is required",
        "appBudgetItem",
        "invalidrequest",
      );
    }

    const data = await create("budget_items", {
      ...body,
      created_by: userId,
    });

    return createSuccessResponse(data, 201);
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
        "Budget Item ID is required",
        "appBudgetItem",
        "idrequired",
      );
    }

    const body = await request.json();

    // Only amount and category are editable on an item. Never spread the
    // body: it would let a client write any column (budget_id, created_by…).
    const updateData: Record<string, unknown> = {};
    for (const field of ["amount", "category_id"] as const) {
      if (body?.[field] !== undefined) updateData[field] = body[field];
    }

    const data = await update("budget_items", id, {
      ...updateData,
      last_modified_by: userId,
    });

    return createSuccessResponse(data);
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function DELETE(
  _: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];

    if (!id) {
      throw new BadRequestAlertException(
        "Budget Item ID is required",
        "appBudgetItem",
        "idrequired",
      );
    }

    await deleteById("budget_items", id);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return createErrorResponse(error);
  }
}
