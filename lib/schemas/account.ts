import { z } from "zod";

import { accountKinds, type AccountKind } from "@/lib/constants";

const accountKindValues = accountKinds.map((k) => k.value) as [
  AccountKind,
  ...AccountKind[],
];

const dayOfMonth = z
  .number()
  .int("O dia deve ser um número inteiro")
  .min(1, "O dia deve ser entre 1 e 31")
  .max(31, "O dia deve ser entre 1 e 31");

/**
 * Fields a client may write on thc.user_accounts. Zod strips every other key,
 * so `id`, `user_id`, `deactivated_at`, `created_at` and the like can't be set
 * through the API. `kind` stays optional here because older accounts have no
 * type; the form requires it for new input.
 */
const accountFields = {
  identification: z
    .string()
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres")
    .max(50, "O nome deve ter no máximo 50 caracteres"),
  kind: z.enum(accountKindValues).nullable().optional(),
  currency: z
    .string()
    .length(3, "A moeda deve ter 3 letras")
    .nullable()
    .optional(),
  credit_limit: z
    .number()
    .min(0, "O limite não pode ser negativo")
    .nullable()
    .optional(),
  bill_closing_day: dayOfMonth.nullable().optional(),
  bill_due_day: dayOfMonth.nullable().optional(),
  institution_id: z.uuid("Banco inválido").nullable().optional(),
};

export const accountCreateSchema = z.object({
  ...accountFields,
  initial_amount: z.number().optional(),
});

export const accountUpdateSchema = z.object(accountFields).partial();

export type AccountCreateInput = z.infer<typeof accountCreateSchema>;
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;

const CARD_FIELDS = ["credit_limit", "bill_closing_day", "bill_due_day"] as const;

/**
 * Limit and bill days only mean something for a credit card. When the payload
 * sets any other type, clear them so the form's defaults (0, 5, 15) aren't
 * stored on checking accounts or wallets.
 */
export function clearCardFieldsUnlessCard<T extends AccountUpdateInput>(
  data: T,
): T {
  if (data.kind === undefined || data.kind === "CREDIT_CARD") return data;
  const cleared = { ...data };
  for (const field of CARD_FIELDS) cleared[field] = null;
  return cleared;
}

/**
 * Cash has no bank. When the payload sets CASH, store no bank, even if it
 * sent one (older clients may still send the form's hidden bank).
 */
export function clearBankForCash<T extends AccountUpdateInput>(data: T): T {
  if (data.kind !== "CASH") return data;
  return { ...data, institution_id: null };
}
