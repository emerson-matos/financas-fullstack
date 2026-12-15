"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { BackButton } from "@/components/back-button";
import { Heading } from "@/components/heading";
import {
  AccountForm,
  type FormValues,
} from "@/components/layout/accounts/account-create";
import { Separator } from "@/components/ui/separator";
import { useCreateAccount } from "@/hooks/use-accounts";
import { useToast } from "@/hooks/use-toast";

export default function CreateAccountPage() {
  const router = useRouter();
  const { toast } = useToast();
  const createAccountMutation = useCreateAccount();
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (values: FormValues) => {
    startTransition(async () => {
      try {
        const newAccount = await createAccountMutation.mutateAsync({
          identification: values.identification,
          initial_amount: values.initial_amount,
          currency: values.currency,
          kind: values.kind,
          credit_limit: values.credit_limit,
          bill_closing_day: values.bill_closing_day,
          bill_due_day: values.bill_due_day,
        });

        toast({
          title: "Conta criada com sucesso",
          description: `A conta "${values.identification}" foi adicionada.`,
        });
        // Leave the form so a second click can't create a duplicate account.
        router.push(
          newAccount?.id
            ? `/dashboard/accounts/${newAccount.id}`
            : "/dashboard/accounts",
        );
      } catch (error) {
        console.error(error);
        toast({
          title: "Erro ao criar a conta",
          description: "Não foi possível criar a conta. Tente novamente.",
          variant: "destructive",
        });
      }
    });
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
        onSubmit={handleSubmit}
        isLoading={isLoading}
        onClose={() => router.push("/dashboard/accounts")}
        mode="create"
      />
    </div>
  );
}
