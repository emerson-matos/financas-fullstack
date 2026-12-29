"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import * as React from "react";
import { useEffect, useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useAccounts } from "@/hooks/use-accounts";
import { institutionLabel, useInstitutions } from "@/hooks/use-institutions";
import { suggestAccountName } from "@/lib/accounts/suggest-name";
import { accountKinds, currencies, type AccountKind } from "@/lib/constants";

/** Radix Select can't hold an empty value, so "no bank" is a sentinel. */
const NO_BANK = "none";

const accountKindValues = accountKinds.map((k) => k.value) as [
  AccountKind,
  ...AccountKind[],
];

const formSchema = z.object({
  initial_amount: z.number().optional(),
  identification: z
    .string()
    .trim()
    .min(2, "Identificação deve ter pelo menos 2 caracteres")
    .max(50, "Identificação deve ter no máximo 50 caracteres"),
  currency: z.string().min(3).max(3),
  // Required for new input; older accounts without a type must pick one when
  // edited. The API still accepts a missing type.
  kind: z.enum(accountKindValues, { error: "Selecione o tipo da conta" }),
  // Credit card specific fields
  credit_limit: z.number().min(0, "O limite não pode ser negativo").optional(),
  bill_closing_day: z.number().min(1).max(31).optional(),
  bill_due_day: z.number().min(1).max(31).optional(),
  institution_id: z.string().nullable().optional(),
});

export type FormValues = z.infer<typeof formSchema>;

/** Field messages the server sent back, such as a name already in use. */
export type AccountFormServerErrors = Partial<
  Record<"identification", string>
>;

interface AccountFormProps {
  /**
   * May return field errors from the server; the form shows them under the
   * field and keeps what the user typed.
   */
  onSubmit: (
    values: FormValues,
    options: { addAnother: boolean },
  ) => void | AccountFormServerErrors | Promise<void | AccountFormServerErrors>;
  isLoading: boolean;
  onClose?: () => void;
  defaultValues?: Partial<FormValues>;
  mode?: "create" | "edit";
}

// Shared form component for create and edit
export function AccountForm({
  onSubmit,
  isLoading,
  onClose,
  defaultValues,
  mode = "create",
}: AccountFormProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      identification: "",
      initial_amount: 0,
      currency: "BRL",
      kind: undefined,
      credit_limit: 0,
      bill_closing_day: 5,
      bill_due_day: 15,
      institution_id: null,
      ...defaultValues,
    },
  });

  // Reset form when defaultValues change (for edit mode)
  useEffect(() => {
    if (defaultValues) {
      form.reset({
        identification: defaultValues.identification || "",
        initial_amount: defaultValues.initial_amount || 0,
        currency: defaultValues.currency || "BRL",
        kind: defaultValues.kind || undefined,
        credit_limit: defaultValues.credit_limit || 0,
        bill_closing_day: defaultValues.bill_closing_day || 5,
        bill_due_day: defaultValues.bill_due_day || 15,
        // reset() replaces every value: without this an edit drops the bank.
        institution_id: defaultValues.institution_id ?? null,
      });
    }
  }, [defaultValues, form]);

  // Don't reset here: the parent navigates away on success and keeps the
  // user's input on failure so they can retry without retyping.
  // "Criar conta" is the form's submit (Enter included); "Criar e adicionar
  // outra" is a plain button that runs the same validation with addAnother.
  const submitWith = (addAnother: boolean) => async (values: FormValues) => {
    const serverErrors = await onSubmit(values, { addAnother });
    if (serverErrors?.identification) {
      form.setError(
        "identification",
        { type: "server", message: serverErrors.identification },
        { shouldFocus: true },
      );
    }
  };

  const isEditMode = mode === "edit";
  const kind = useWatch({
    control: form.control,
    name: "kind",
  });
  const institutionId = useWatch({
    control: form.control,
    name: "institution_id",
  });
  const {
    data: institutions,
    isLoading: banksLoading,
    isError: banksError,
    isFetching: banksFetching,
    refetch: refetchBanks,
  } = useInstitutions();
  // A retry after a failure counts as loading, so the click shows something.
  const banksFailed = banksError && !banksFetching;
  const banksPending = banksLoading || (banksError && banksFetching);
  // Existing accounts, so the suggestion doesn't propose a name already in use.
  const accounts = useAccounts()?.data;

  // Propose a name ("Nubank Cartão") while the user hasn't written their own:
  // only replace the field when it's empty or still holds our last proposal.
  // Never in edit mode, where the name is the user's.
  const lastSuggestionRef = useRef("");
  useEffect(() => {
    if (isEditMode) return;
    const bank = institutions?.find((i) => i.id === institutionId);
    // Names are unique per bank and type among active accounts; cash has no
    // bank.
    const bankForName = kind === "CASH" ? null : (institutionId ?? null);
    const taken = (accounts ?? [])
      .filter(
        (account) =>
          account.kind === kind &&
          (account.institution_id ?? null) === bankForName,
      )
      .map((account) => account.identification);
    const suggestion = suggestAccountName(
      kind,
      bank ? institutionLabel(bank) : undefined,
      taken,
    );
    const current = form.getValues("identification") ?? "";
    if (current === "" || current === lastSuggestionRef.current) {
      if (suggestion !== current) {
        form.setValue("identification", suggestion, {
          shouldValidate: false,
          shouldDirty: false,
        });
        // An error about the previous name doesn't apply to the new one.
        form.clearErrors("identification");
      }
      lastSuggestionRef.current = suggestion;
    }
  }, [isEditMode, kind, institutionId, institutions, accounts, form]);

  return (
    <form
      onSubmit={form.handleSubmit(submitWith(false))}
      className="mb-8 space-y-8 p-4"
    >
      <FieldGroup>
        <Controller
          control={form.control}
          name="kind"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-kind">Tipo de Conta</FieldLabel>
              <Select onValueChange={field.onChange} value={field.value || ""}>
                <SelectTrigger
                  id="account-kind"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {accountKinds.map((kind) => (
                    <SelectItem key={kind.value} value={kind.value}>
                      {kind.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>Tipo ou categoria da conta</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        {kind !== "CASH" && (
          <Controller
            control={form.control}
            name="institution_id"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-institution">Banco</FieldLabel>
                <Select
                  onValueChange={(value) =>
                    field.onChange(value === NO_BANK ? null : value)
                  }
                  value={field.value ?? NO_BANK}
                  // Without the list, a saved bank would show as an empty
                  // box; keep it as it is until the list is back.
                  disabled={
                    banksPending || (banksFailed && field.value != null)
                  }
                >
                  <SelectTrigger
                    id="account-institution"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Selecione o banco" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_BANK}>Sem banco</SelectItem>
                    {field.value != null &&
                      !institutions?.some((i) => i.id === field.value) && (
                        // A saved bank while the list is missing.
                        <SelectItem value={field.value}>Banco salvo</SelectItem>
                      )}
                    {institutions?.map((institution) => (
                      <SelectItem key={institution.id} value={institution.id}>
                        {institutionLabel(institution)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {banksPending ? (
                  <FieldDescription>Carregando bancos...</FieldDescription>
                ) : banksFailed ? (
                  <FieldDescription className="text-destructive">
                    Não consegui carregar a lista de bancos.
                    {field.value != null && " O banco atual fica como está."}{" "}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      onClick={() => void refetchBanks()}
                    >
                      Tentar de novo
                    </Button>
                  </FieldDescription>
                ) : (
                  <FieldDescription>
                    Contas e cartões do mesmo banco ficam juntos. Seu banco não
                    está na lista? Deixe &quot;Sem banco&quot; por enquanto.
                  </FieldDescription>
                )}
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        )}

        <Controller
          control={form.control}
          name="identification"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-identification">
                Identificação da Conta
              </FieldLabel>
              <Input
                {...field}
                id="account-identification"
                placeholder="Ex: Nubank, Itaú, Conta Poupança..."
                autoComplete="off"
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>
                Nome ou descrição para identificar esta conta
              </FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="currency"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-currency">Moeda</FieldLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <SelectTrigger
                  id="account-currency"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue placeholder="Selecione a moeda" />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((currency) => (
                    <SelectItem key={currency.value} value={currency.value}>
                      {currency.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>Moeda principal desta conta</FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        {!isEditMode && (
          <Controller
            control={form.control}
            name="initial_amount"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-initial-amount">
                  Saldo Inicial
                </FieldLabel>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  id="account-initial-amount"
                  value={field.value}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    const value =
                      e.target.value === "" ? 0 : Number(e.target.value);
                    field.onChange(value);
                  }}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Saldo atual desta conta (positivo para crédito, negativo para
                  débito/empréstimos)
                </FieldDescription>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        )}

        {kind === "CREDIT_CARD" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Controller
              control={form.control}
              name="credit_limit"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="account-credit-limit">
                    Limite de Crédito
                  </FieldLabel>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    id="account-credit-limit"
                    value={field.value}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const value =
                        e.target.value === "" ? 0 : Number(e.target.value);
                      field.onChange(value);
                    }}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="bill_closing_day"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="account-bill-closing-day">
                    Fechamento (Dia)
                  </FieldLabel>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    id="account-bill-closing-day"
                    value={field.value}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const value =
                        e.target.value === "" ? 1 : Number(e.target.value);
                      field.onChange(value);
                    }}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="bill_due_day"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="account-bill-due-day">
                    Vencimento (Dia)
                  </FieldLabel>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    id="account-bill-due-day"
                    value={field.value}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const value =
                        e.target.value === "" ? 1 : Number(e.target.value);
                      field.onChange(value);
                    }}
                    onBlur={field.onBlur}
                    name={field.name}
                    ref={field.ref}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </div>
        )}
      </FieldGroup>

      <div className="flex flex-col sm:flex-row gap-3 w-full">
        <div className="flex gap-3 flex-1 w-full">
          {onClose && (
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancelar
            </Button>
          )}

          <Button
            type="submit"
            disabled={isLoading}
            className="flex-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isEditMode ? "Salvando..." : "Criando conta..."}
              </>
            ) : isEditMode ? (
              <>
                <Save className="mr-2 h-4 w-4" />
                Salvar Alterações
              </>
            ) : (
              <>Criar conta</>
            )}
          </Button>

          {!isEditMode && (
            <Button
              type="button"
              variant="secondary"
              disabled={isLoading}
              className="flex-1"
              onClick={form.handleSubmit(submitWith(true))}
            >
              Criar e adicionar outra
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
