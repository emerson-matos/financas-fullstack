import { z } from "zod";

export const budgetFormSchema = z
  .object({
    name: z.string().min(1, "O nome do orçamento é obrigatório"),
    start_date: z.date({
      message: "A data de início é obrigatória",
    }),
    end_date: z.date({
      message: "A data de término é obrigatória",
    }),
    is_active: z.boolean(),
    budget_items: z
      .array(
        z.object({
          category_id: z.string().min(1, "Selecione uma categoria"),
          amount: z
            .string()
            .refine(
              (val) =>
                !Number.isNaN(Number.parseFloat(val)) &&
                Number.parseFloat(val) >= 0,
              "O valor deve ser um número positivo",
            ),
        }),
      )
      .min(1, "Adicione pelo menos uma categoria"),
  })
  .refine((data) => data.end_date > data.start_date, {
    message: "A data de término deve ser posterior à data de início",
    path: ["end_date"],
  });

export type BudgetFormValues = z.infer<typeof budgetFormSchema>;
