import { NextRequest, NextResponse } from "next/server";
import { createErrorResponse, createSuccessResponse } from "@/lib/api/handlers";
import { requireAuth } from "@/lib/api/auth";
import {
  BadRequestAlertException,
  ForbiddenException,
  NotFoundException,
} from "@/lib/api/errors";
import {
  paginate,
  findById,
  create,
  update,
  deleteById,
} from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id?: string[] }> },
) {
  try {
    await requireAuth();
    const resolvedParams = await params;
    const id = resolvedParams?.id?.[0];

    const { searchParams } = new URL(request.url);

    if (id) {
      const data = await findById("group_memberships", id);
      if (!data) {
        throw new NotFoundException(
          "Group Membership not found",
          "appGroupMembership",
          "notfound",
        );
      }
      return createSuccessResponse(data);
    }

    const page = Math.max(0, parseInt(searchParams.get("page") || "0") || 0);
    const size = Math.max(1, parseInt(searchParams.get("size") || "20") || 20);
    const sort = searchParams.get("sort") || "id";
    const [sortField, sortOrder] = sort.split(",");

    const data = await paginate("group_memberships", {
      page,
      size,
      sort: sortField,
      order: (sortOrder as "asc" | "desc") || "asc",
    });

    return createSuccessResponse(data);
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
        "appGroupMembership",
        "invalidrequest",
      );
    }

    const data = await create("group_memberships", {
      group_id: body.group_id,
      user_id: body.user_id,
      user_role: body.user_role || "member",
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
        "Group Membership ID is required",
        "appGroupMembership",
        "idrequired",
      );
    }

    const target = await findById("group_memberships", id);
    if (!target) {
      throw new NotFoundException(
        "Group Membership not found",
        "appGroupMembership",
        "notfound",
      );
    }

    const supabase = await createClient();
    const { data: membership } = await supabase
      .from("group_memberships")
      .select("user_role")
      .eq("group_id", target.group_id)
      .eq("user_id", userId)
      .single();

    if (!membership || membership.user_role !== "admin") {
      throw new ForbiddenException(
        "You don't have permission to modify this group's members",
      );
    }

    const body = await request.json();
    const data = await update("group_memberships", id, {
      ...body,
      last_modified_by: userId,
    });

    return createSuccessResponse(data);
  } catch (error) {
    return createErrorResponse(error);
  }
}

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
        "Group Membership ID is required",
        "appGroupMembership",
        "idrequired",
      );
    }

    await deleteById("group_memberships", id);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return createErrorResponse(error);
  }
}
