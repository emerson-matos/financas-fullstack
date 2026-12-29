import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  exceptQueryKey,
  forgetDeletedQuery,
} from "@/lib/forget-deleted-query";
import { accountService } from "@/lib/services/accounts";
import type { Account } from "@/lib/types";

export const useAccounts = (params?: {
  page?: number;
  size?: number;
  sort?: Array<string>;
}) => {
  const queryParams = {
    page: 0,
    // Lists, totals and account pickers read this one page; 10 hid accounts.
    size: 100,
    sort: ["identification,asc"],
    ...params,
  };
  return useQuery({
    queryKey: ["accounts", "all", queryParams],
    queryFn: () => accountService.getAccounts(queryParams),
    select: (data) => data.content,
  });
};

export const useAccount = (id: string) => {
  return useQuery({
    queryKey: ["accounts", id],
    queryFn: () => accountService.getAccount(id),
    enabled: !!id,
  });
};

export const useCreateAccount = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Partial<Account> & { initial_amount?: number }) =>
      accountService.createAccount(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      // Creating an account adds its "Saldo Inicial" transaction; deleting or
      // renaming one changes the Transações list too.
      queryClient.invalidateQueries({ queryKey: ["timeline"] });
    },
  });
};

export const useUpdateAccount = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Account> }) =>
      accountService.updateAccount(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      // Creating an account adds its "Saldo Inicial" transaction; deleting or
      // renaming one changes the Transações list too.
      queryClient.invalidateQueries({ queryKey: ["timeline"] });
      queryClient.invalidateQueries({ queryKey: ["accounts", id] });
    },
  });
};

export const useDeleteAccount = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => accountService.deleteAccount(id),
    onSuccess: (_, id) => {
      // Drop the deleted record instead of refetching it (it would 404).
      const detailKey = ["accounts", id];
      forgetDeletedQuery(queryClient, detailKey);
      queryClient.invalidateQueries({
        queryKey: ["accounts"],
        predicate: exceptQueryKey(detailKey),
      });
      // The account's transactions leave the Transações list.
      queryClient.invalidateQueries({ queryKey: ["timeline"] });
    },
  });
};
