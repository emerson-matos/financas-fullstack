"use client";

import { useRouter } from "next/navigation";
import { useMemo, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccount, useUpdateAccount } from "@/hooks/use-accounts";
import { useToast } from "@/hooks/use-toast";
import {
  AccountForm,
  type AccountFormServerErrors,
  type FormValues,
} from "@/components/layout/accounts/account-create";
import { getUserErrorMessage, HttpError } from "@/lib/api";

interface AccountEditFormProps {
  accountId: string;
}

export function AccountEditForm({ accountId }: AccountEditFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const { data: account, isLoading } = useAccount(accountId);
  const updateAccountMutation = useUpdateAccount();

  // A new object on every render would make AccountForm reset itself (and
  // drop a server error) each time the mutation state changes.
  const defaultValues = useMemo(
    () =>
      account
        ? {
            identification: account.identification || "",
            currency: account.currency || "BRL",
            kind: account.kind || undefined,
            credit_limit: account.credit_limit || 0,
            bill_closing_day: account.bill_closing_day || 5,
            bill_due_day: account.bill_due_day || 15,
            institution_id: account.institution_id ?? null,
          }
        : undefined,
    [account],
  );

  const handleSubmit = async (
    values: FormValues,
  ): Promise<AccountFormServerErrors | void> => {
    const isCard = values.kind === "CREDIT_CARD";
    try {
      // initial_amount only exists on create; the table has no such column.
      await updateAccountMutation.mutateAsync({
        id: accountId,
        data: {
          identification: values.identification,
          currency: values.currency,
          kind: values.kind,
          credit_limit: isCard ? values.credit_limit : undefined,
          bill_closing_day: isCard ? values.bill_closing_day : undefined,
          bill_due_day: isCard ? values.bill_due_day : undefined,
          institution_id:
            values.kind === "CASH" ? null : (values.institution_id ?? null),
        },
      });
      toast({
        title: "Conta atualizada",
        description: "As alterações foram salvas com sucesso.",
      });
      startTransition(() => {
        router.push(`/dashboard/accounts/${accountId}`);
      });
    } catch (error) {
      console.error("Failed to update account:", error);
      if (error instanceof HttpError && error.errorKey === "duplicate_account") {
        return { identification: error.serverMessage };
      }
      toast({
        title: "Erro ao atualizar a conta",
        description: getUserErrorMessage(
          error,
          "Não foi possível salvar as alterações.",
        ),
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <Skeleton className="h-6 w-48" />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!account) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Conta não encontrada
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Editar Conta</CardTitle>
      </CardHeader>
      <CardContent>
        <AccountForm
          onSubmit={handleSubmit}
          isLoading={isPending || updateAccountMutation.isPending}
          onClose={() => router.back()}
          mode="edit"
          defaultValues={defaultValues}
        />
      </CardContent>
    </Card>
  );
}
