import { NextRequest } from "next/server";
import {
  createErrorResponse,
  createPagedContent,
  createSuccessResponse,
} from "@/lib/api/handlers";
import { requireAuth } from "@/lib/api/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Banks and other institutions the user can link accounts to: the shared
 * catalog (user_id NULL) plus the user's own, as RLS allows. The list is
 * small, so it is returned whole in the usual { content, page } shape.
 */
export async function GET(_request: NextRequest) {
  try {
    await requireAuth();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("institutions")
      .select("id, user_id, name, short_name, code, color")
      .order("name", { ascending: true });

    if (error) throw error;

    const content = data ?? [];
    return createSuccessResponse(
      createPagedContent(content, content.length, 0, content.length || 1),
    );
  } catch (error) {
    return createErrorResponse(error);
  }
}
