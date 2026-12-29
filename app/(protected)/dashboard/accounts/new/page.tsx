"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { BackButton } from "@/components/back-button";
import { Heading } from "@/components/heading";
import {
  AccountForm,
  type AccountFormServerErrors,
  type FormValues,
} from "@/components/layout/accounts/account-create";
import { Separator } from "@/components/ui/separator";
import { useCreateAccount } from "@/hooks/use-accounts";
import { useToast } from "@/hooks/use-toast";
import { getUserErrorMessage, HttpError } from "@/lib/api";

export default function CreateAccountPage() {
  const router = useRouter();
  const { toast } = useToast();
  const createAccountMutation = useCreateAccount();
  const [isPending, startTransition] = useTransition();
  // "Criar e adicionar outra": remount a fresh form that keeps the bank and
  // currency, so the next account of the same bank is quick to add.
  const [formKey, setFormKey] = useState(0);
  const [carry, setCarry] = useState<Partial<FormValues> | undefined>();

  const handleSubmit = async (
    values: FormValues,
    { addAnother }: { addAnother: boolean } = { addAnother: false },
  ): Promise<AccountFormServerErrors | void> => {
    const isCard = values.kind === "CREDIT_CARD";
    const institutionId =
      values.kind === "CASH" ? null : (values.institution_id ?? null);
    try {
      const newAccount = await createAccountMutation.mutateAsync({
        identification: values.identification,
        initial_amount: values.initial_amount,
        currency: values.currency,
        kind: values.kind,
        // Limit and bill days only apply to credit cards.
        credit_limit: isCard ? values.credit_limit : undefined,
        bill_closing_day: isCard ? values.bill_closing_day : undefined,
        bill_due_day: isCard ? values.bill_due_day : undefined,
        institution_id: institutionId,
      });

      toast({
        title: "Conta criada com sucesso",
        description: `A conta "${values.identification}" foi adicionada.`,
      });
      if (addAnother) {
        // Keep the last bank even after a cash account (whose hidden bank
        // field still holds it), so the next account starts there.
        setCarry({
          currency: values.currency,
          institution_id: values.institution_id ?? null,
        });
        setFormKey((key) => key + 1);
        return;
      }
      // Leave the form so a second click can't create a duplicate account.
      startTransition(() => {
        router.push(
          newAccount?.id
            ? `/dashboard/accounts/${newAccount.id}`
            : "/dashboard/accounts",
        );
      });
    } catch (error) {
      console.error(error);
      if (error instanceof HttpError && error.errorKey === "duplicate_account") {
        return { identification: error.serverMessage };
      }
      toast({
        title: "Erro ao criar a conta",
        description: getUserErrorMessage(
          error,
          "Não foi possível criar a conta. Tente novamente.",
        ),
        variant: "destructive",
      });
    }
  };

  const isLoading = isPending || createAccountMutation.isPending;

  return (
    <div className="mx-auto space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="flex items-center justify-between">
        <Heading
          title="Nova Conta"
          description="Adicione uma nova conta financeira ao seu portfólio"
        />
        <BackButton />
      </div>
      <Separator />
      <AccountForm
        key={formKey}
        defaultValues={carry}
        onSubmit={handleSubmit}
        isLoading={isLoading}
        onClose={() => router.push("/dashboard/accounts")}
        mode="create"
      />
    </div>
  );
}
