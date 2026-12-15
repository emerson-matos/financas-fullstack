"use client";

import {
  CardHeader,
  CardFooter,
  CardTitle,
  Card,
  CardContent,
} from "@/components/ui/card";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeftIcon,
  CalendarIcon,
  CreditCardIcon,
  HelpCircleIcon,
  FileText,
  TrendingDownIcon,
  TrendingUpIcon,
  UsersIcon,
} from "lucide-react";
import { useEffect, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAccounts } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import { useToast } from "@/hooks/use-toast";
import {
  useCreateTransaction,
  useTransaction,
  useUpdateTransaction,
} from "@/hooks/use-transactions";
import { useGroup, useGroups } from "@/hooks/use-groups";
import {
  defaultTransactionFormValues,
  transactionFormSchema,
} from "@/lib/schemas/transaction-form";
import { getSafeReturnTo } from "@/lib/safe-return-to";
import type {
  Account,
  Category,
  CreateTransactionRequest,
  Group,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

interface TransactionFormProps {
  transactionId?: string;
  /** Account to preselect; ignored unless it is one of the user's accounts. */
  accountId?: string;
  /** Where to go after creating; only same-origin /dashboard paths are used. */
  returnTo?: string;
  redirect?: boolean;
}

const transactionKindConfig = {
  DEBIT: {
    icon: TrendingDownIcon,
    label: "Débito",
    description: "Dinheiro saindo da conta",
    variant: "destructive" as const,
  },
  CREDIT: {
    icon: TrendingUpIcon,
    label: "Crédito",
    description: "Dinheiro entrando na conta",
    variant: "default" as const,
  },
  TRANSFER: {
    icon: ArrowRightLeftIcon,
    label: "Transferência",
    description: "Movimento entre contas",
    variant: "secondary" as const,
  },
  UNKNOWN: {
    icon: HelpCircleIcon,
    label: "Desconhecido",
    description: "Tipo não identificado",
    variant: "outline" as const,
  },
};

function RequiredBadge() {
  return (
    <Badge variant="destructive" className="text-xs px-1.5 py-0.5">
      obrigatório
    </Badge>
  );
}

export function TransactionForm({
  transactionId,
  accountId: requestedAccountId,
  returnTo,
  redirect,
}: TransactionFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const { data: accounts, isLoading: accountsLoading } = useAccounts();
  // The id comes from the URL: only lock the form to it once we know it's real.
  const accountId = accounts?.some(
    (account: Account) => account.id === requestedAccountId,
  )
    ? requestedAccountId
    : undefined;
  const { data: categories, isLoading: categoriesLoading } = useCategories();
  const { data: transactionData, isLoading: transactionLoading } =
    useTransaction(transactionId || "");
  const { data: groups } = useGroups();

  const { mutate: createTransaction, isPending: isCreating } =
    useCreateTransaction();
  const { mutate: updateTransaction, isPending: isUpdating } =
    useUpdateTransaction();

  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      ...defaultTransactionFormValues,
      category_id: transactionData?.category_id || "",
      account_id:
        transactionData?.account?.id ||
        transactionData?.account_id ||
        accountId ||
        "",
      splits: [],
      groupId: transactionData?.group_id || "",
    },
  });

  const selectedKind = useWatch({ control: form.control, name: "kind" });
  const watchedAccountId = useWatch({
    control: form.control,
    name: "account_id",
  });
  const watchedGroupId = useWatch({ control: form.control, name: "groupId" });
  useGroup(watchedGroupId === "none" ? "" : watchedGroupId || ""); // Prefetch or just keep hook active

  // If we don't need selectedGroup for members anymore, we can ignore the return.
  // But wait, the Group Selector disables itself if transactionData.group_id is set.
  // Do we need selectedGroup for anything else? No.

  const selectedAccount = accounts?.find(
    (account: Account) => account.id === watchedAccountId,
  );

  // Filter accounts for destination (exclude source account)
  const availableDestinationAccounts = accounts?.filter(
    (account: Account) => account.id !== watchedAccountId,
  );

  // Auto-sync currency when account is selected
  useEffect(() => {
    if (selectedAccount && !transactionId) {
      form.setValue("currency", selectedAccount.currency || "BRL");
    }
  }, [selectedAccount, transactionId, form]);

  // Auto-select account if only one exists and none is selected
  useEffect(() => {
    if (
      accounts?.length === 1 &&
      !watchedAccountId &&
      !accountId &&
      !transactionId
    ) {
      form.setValue("account_id", accounts[0].id);
    }
  }, [accounts, watchedAccountId, accountId, transactionId, form]);

  useEffect(() => {
    if (transactionData) {
      form.reset({
        account_id: transactionData.account_id,
        category_id: transactionData.category_id || "",
        name: transactionData.name || transactionData.description || "",
        amount: Math.abs(transactionData.amount),
        description: transactionData.description || "",
        transacted_at: transactionData.transacted_at
          ? new Date(transactionData.transacted_at)
          : new Date(),
        kind: transactionData.kind as
          | "DEBIT"
          | "CREDIT"
          | "TRANSFER"
          | "UNKNOWN",
        currency: transactionData.account?.currency || "BRL",
        destination_account_id: "",
        // Stored splits are category splits (no userId) and have no input here;
        // loading them made the member-split schema fail with no visible error.
        splits: [],
      });
    } else if (accountId) {
      form.setValue("account_id", accountId);
    }
  }, [transactionData, accountId, form]);

  function onSubmit(values: TransactionFormValues) {
    const requestData: CreateTransactionRequest = {
      accountId: values.account_id,
      // Transfers don't have a category
      categoryId: values.kind === "TRANSFER" ? undefined : values.category_id,
      name: values.name,
      amount: values.amount,
      description: values.description || "",
      transactedAt: values.transacted_at.toISOString(),
      currency: values.currency,
      kind: values.kind,
      ...(values.kind === "TRANSFER" && values.destination_account_id
        ? { destinationAccountId: values.destination_account_id }
        : {}),
      splits: values.splits,
    };

    startTransition(() => {
      if (transactionId) {
        updateTransaction(
          { id: transactionId, data: requestData },
          {
            onSuccess: () => {
              toast({
                title: "Transação atualizada!",
                description: "As alterações foram salvas com sucesso.",
              });
              if (redirect) {
                router.back();
              } else {
                router.push(`/dashboard/transactions/${transactionId}`);
              }
            },
            onError: () => {
              toast({
                title: "Erro ao atualizar a transação",
                description:
                  "Não foi possível salvar as alterações. Tente novamente em alguns instantes.",
                variant: "destructive",
              });
            },
          },
        );
      } else {
        createTransaction(requestData, {
          onSuccess: () => {
            toast({
              title: "Transação criada!",
              description: "A transação foi adicionada com sucesso.",
            });
            // Leave the form so a second click can't create a duplicate.
            if (redirect) {
              router.back();
            } else {
              router.push(
                getSafeReturnTo(returnTo) ??
                  (accountId
                    ? `/dashboard/accounts/${accountId}`
                    : "/dashboard/transactions"),
              );
            }
          },
          onError: () => {
            toast({
              title: "Erro ao criar a transação",
              description:
                "Não foi possível criar a transação. Tente novamente em alguns instantes.",
              variant: "destructive",
            });
          },
        });
      }
    });
  }

  // Validation errors on fields without a visible input (e.g. splits) would
  // otherwise make the submit button look like it does nothing.
  function onInvalid() {
    toast({
      title: "Verifique os campos do formulário",
      description: "Alguns campos estão inválidos ou não foram preenchidos.",
      variant: "destructive",
    });
  }

  const isLoading = accountsLoading || categoriesLoading || transactionLoading;
  const isSubmitting = isCreating || isUpdating || isPending;

  if (isLoading) {
    return (
      <div
        className="flex items-center justify-center min-h-100"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-3">
          <div
            className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"
            aria-hidden="true"
          />
          <span className="text-muted-foreground">
            Carregando formulário...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="size-5" />
            Informações Gerais
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-6">
          <form
            onSubmit={form.handleSubmit(onSubmit, onInvalid)}
            className="space-y-8"
          >
            {/* Essential Information */}
            <div className="space-y-4">
              <div className="grid gap-4 py-4">
                {/* Account Selection */}
                <Controller
                  control={form.control}
                  name="account_id"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel
                        htmlFor={field.name}
                        className="flex items-center gap-2"
                      >
                        Conta
                        <RequiredBadge />
                      </FieldLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={
                          !!accountId ||
                          !!transactionData?.account_id ||
                          !!transactionData?.account?.id
                        }
                      >
                        <SelectTrigger
                          id={field.name}
                          className={cn(
                            "transition-colors",
                            field.value ? "border-primary/50" : "",
                          )}
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue placeholder="Selecione uma conta" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts?.map((account: Account) => (
                            <SelectItem key={account.id} value={account.id}>
                              <div className="flex items-center justify-between w-full">
                                <span>{account.identification}</span>
                                <Badge
                                  variant="outline"
                                  className="ml-2 text-xs"
                                >
                                  {account.currency}
                                </Badge>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />

                {/* Transaction Type */}
                <Controller
                  control={form.control}
                  name="kind"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel
                        htmlFor={field.name}
                        className="flex items-center gap-2"
                      >
                        Tipo de Transação
                        <RequiredBadge />
                      </FieldLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <SelectTrigger
                          id={field.name}
                          className={cn(
                            "transition-colors",
                            field.value ? "border-primary/50" : "",
                          )}
                          aria-invalid={fieldState.invalid}
                        >
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(transactionKindConfig).map(
                            ([value, config]) => {
                              const Icon = config.icon;
                              return (
                                <SelectItem key={value} value={value}>
                                  <div className="flex items-center gap-2">
                                    <Icon className="h-4 w-4" />
                                    <div className="flex flex-col">
                                      <span>{config.label}</span>
                                      <span className="text-xs text-muted-foreground">
                                        {config.description}
                                      </span>
                                    </div>
                                  </div>
                                </SelectItem>
                              );
                            },
                          )}
                        </SelectContent>
                      </Select>
                      {selectedKind && (
                        <div className="flex items-center gap-2 mt-2">
                          <Badge
                            variant={
                              transactionKindConfig[selectedKind].variant
                            }
                          >
                            {transactionKindConfig[selectedKind].label}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {transactionKindConfig[selectedKind].description}
                          </span>
                        </div>
                      )}
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />

                {/* Destination Account - Only shown for TRANSFER */}
                {selectedKind === "TRANSFER" && (
                  <Controller
                    control={form.control}
                    name="destination_account_id"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel
                          htmlFor={field.name}
                          className="flex items-center gap-2"
                        >
                          Conta de Destino
                          <RequiredBadge />
                        </FieldLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                        >
                          <SelectTrigger
                            id={field.name}
                            className={cn(
                              "transition-colors",
                              field.value ? "border-primary/50" : "",
                            )}
                            aria-invalid={fieldState.invalid}
                          >
                            <SelectValue placeholder="Selecione a conta de destino" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableDestinationAccounts?.map(
                              (account: Account) => (
                                <SelectItem key={account.id} value={account.id}>
                                  <div className="flex items-center justify-between w-full">
                                    <span>{account.identification}</span>
                                    <Badge
                                      variant="outline"
                                      className="ml-2 text-xs"
                                    >
                                      {account.currency}
                                    </Badge>
                                  </div>
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                        <FieldDescription>
                          O valor será transferido da conta de origem para esta
                          conta
                        </FieldDescription>
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />
                )}

                {/* Amount and Currency */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <Controller
                      control={form.control}
                      name="amount"
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel
                            htmlFor={field.name}
                            className="flex items-center gap-2"
                          >
                            Valor
                            <RequiredBadge />
                          </FieldLabel>
                          <Input
                            id={field.name}
                            type="number"
                            step="0.01"
                            placeholder="0,00"
                            className={cn(
                              "text-lg font-medium transition-colors",
                              field.value > 0 ? "border-primary/50" : "",
                            )}
                            value={field.value}
                            onChange={(e) =>
                              field.onChange(
                                Number.parseFloat(e.target.value) || 0,
                              )
                            }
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
                  <Controller
                    control={form.control}
                    name="currency"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={field.name}>Moeda</FieldLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                        >
                          <SelectTrigger
                            id={field.name}
                            aria-invalid={fieldState.invalid}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="BRL">BRL</SelectItem>
                            <SelectItem value="USD">USD</SelectItem>
                            <SelectItem value="EUR">EUR</SelectItem>
                          </SelectContent>
                        </Select>
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />
                </div>

                {/* Date and Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Controller
                    control={form.control}
                    name="transacted_at"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel
                          htmlFor="transacted_at_date"
                          className="flex items-center gap-2"
                        >
                          Data
                          <RequiredBadge />
                        </FieldLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              id="transacted_at_date"
                              variant="outline"
                              className={cn(
                                "w-full pl-3 text-left font-normal transition-colors",
                                !field.value && "text-muted-foreground",
                                field.value && "border-primary/50",
                              )}
                              aria-invalid={fieldState.invalid}
                            >
                              {field.value instanceof Date &&
                              !isNaN(field.value.getTime()) ? (
                                new Intl.DateTimeFormat("pt-br").format(
                                  field.value,
                                )
                              ) : (
                                <span>Selecione uma data</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={(date) => {
                                if (!date) return;
                                const newDate = new Date(field.value);
                                newDate.setFullYear(date.getFullYear());
                                newDate.setMonth(date.getMonth());
                                newDate.setDate(date.getDate());
                                field.onChange(newDate);
                              }}
                            />
                          </PopoverContent>
                        </Popover>
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />

                  <Controller
                    control={form.control}
                    name="transacted_at"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="transacted_at_time">
                          Hora
                        </FieldLabel>
                        <Input
                          id="transacted_at_time"
                          type="text"
                          placeholder="HH:mm"
                          value={
                            field.value instanceof Date &&
                            !isNaN(field.value.getTime())
                              ? `${String(field.value.getHours()).padStart(2, "0")}:${String(field.value.getMinutes()).padStart(2, "0")}`
                              : ""
                          }
                          onChange={(e) => {
                            const timeStr = e.target.value;
                            const [hours, minutes] = timeStr
                              .split(":")
                              .map(Number);
                            if (
                              !isNaN(hours) &&
                              !isNaN(minutes) &&
                              hours >= 0 &&
                              hours < 24 &&
                              minutes >= 0 &&
                              minutes < 60
                            ) {
                              const newDate = new Date(field.value);
                              newDate.setHours(hours);
                              newDate.setMinutes(minutes);
                              newDate.setSeconds(0);
                              newDate.setMilliseconds(0);
                              field.onChange(newDate);
                            }
                          }}
                          className={cn(
                            "transition-colors font-mono",
                            field.value ? "border-primary/50" : "",
                          )}
                        />
                        <FieldDescription>
                          Formato: HH:mm (24h)
                        </FieldDescription>
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />
                </div>
              </div>
            </div>

            {/* Details Section */}
            {/* Name */}
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    Nome da Transação
                  </FieldLabel>
                  <Input
                    id={field.name}
                    {...field}
                    placeholder="Ex: Compra no supermercado, Pagamento de salário..."
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    Um nome descritivo para identificar rapidamente a transação
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Category - Hidden for TRANSFER transactions */}
            {selectedKind === "TRANSFER" ? (
              <Field>
                <FieldLabel>Categoria</FieldLabel>
                <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-input bg-muted text-muted-foreground">
                  <ArrowRightLeftIcon className="h-4 w-4" />
                  <span>Transferência</span>
                </div>
                <FieldDescription>
                  Transferências não podem ter categoria alterada
                </FieldDescription>
              </Field>
            ) : (
              <Controller
                control={form.control}
                name="category_id"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>Categoria</FieldLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue placeholder="Selecione uma categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories?.map((category: Category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Ajuda a organizar e analisar seus gastos
                    </FieldDescription>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            )}

            {/* Group Selection */}
            {selectedKind !== "TRANSFER" && (
              <Controller
                control={form.control}
                name="groupId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel
                      htmlFor={field.name}
                      className="flex items-center gap-2"
                    >
                      <UsersIcon className="h-4 w-4" />
                      Grupo (Opcional)
                    </FieldLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={!!transactionData?.group_id}
                    >
                      <SelectTrigger
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue placeholder="Sem grupo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhum</SelectItem>
                        {groups?.content?.map((group: Group) => (
                          <SelectItem key={group.id} value={group.id}>
                            {group.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Associe esta transação a um grupo para dividir despesas
                    </FieldDescription>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            )}

            {/* Description */}
            <Controller
              control={form.control}
              name="description"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel
                    htmlFor={field.name}
                    className="flex items-center gap-2"
                  >
                    Descrição
                    <RequiredBadge />
                  </FieldLabel>
                  <Textarea
                    id={field.name}
                    {...field}
                    placeholder="Descreva os detalhes da transação..."
                    className="min-h-[80px] resize-none"
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    Detalhes importantes sobre a transação
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            {/* Submit Actions */}
            <CardFooter className="pt-4 flex flex-col sm:flex-row gap-3 w-full">
              {isSubmitting && (
                <div
                  className="mt-4 p-3 bg-muted rounded-md"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <div
                      className="animate-pulse h-2 w-2 bg-primary rounded-full"
                      aria-hidden="true"
                    />
                    Processando sua transação...
                  </div>
                </div>
              )}
              <div className="flex gap-3 flex-1 w-full">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isSubmitting}
                  className="flex-1"
                  size="lg"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-2"
                  size="lg"
                >
                  {isSubmitting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                      {transactionId ? "Salvando..." : "Criando..."}
                    </>
                  ) : (
                    <>
                      <CreditCardIcon className="h-4 w-4 mr-2" />
                      {transactionId ? "Salvar Alterações" : "Criar Transação"}
                    </>
                  )}
                </Button>
              </div>
            </CardFooter>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
