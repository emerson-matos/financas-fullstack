import type {
  BulkImportResult,
  CreateTransactionRequest,
  ImportRequest,
  ImportResult,
  PageResponse,
  Transaction,
  TransactionFilter,
  UpdateTransactionRequest,
} from "@/lib/types";

import { api } from "@/lib/api";
import { formatDateOnly } from "@/lib/date-only";

export const transactionService = {
  async getTransactions(params: TransactionFilter = {}) {
    const response = await api.get<PageResponse<Transaction>>("/transactions", {
      params: {
        page: params.page,
        size: params.size,
        search: params.search,
        sort: params.sort?.join(","),
        start_date: params.startDate && formatDateOnly(params.startDate),
        end_date: params.endDate && formatDateOnly(params.endDate),
        account_id: params.accountId,
      },
    });
    return response.data;
  },

  async getTransaction(id: string) {
    const response = await api.get<Transaction>(`/transactions/${id}`);
    const data = response.data;
    const result = {
      ...data,
      account_id: data.account?.id,
      category_id: data.category?.id,
    };
    return result;
  },

  async createTransaction(data: CreateTransactionRequest) {
    // Map frontend data to backend DTO format
    const backendPayload = {
      name: data.name,
      description: data.description,
      currency: data.currency || "BRL",
      kind: data.kind, // DEBIT, CREDIT, TRANSFER, or UNKNOWN
      transacted_at: data.transactedAt, // Already formatted as LocalDate
      amount: data.amount,
      account: {
        id: data.accountId,
      },
      category: data.categoryId
        ? {
            id: data.categoryId,
          }
        : null,
      // For TRANSFER transactions, include destination account
      destination_account:
        data.kind === "TRANSFER" && data.destinationAccountId
          ? { id: data.destinationAccountId }
          : null,
      group_id: data.groupId,
      split_proposal:
        data.groupId && data.splits?.length
          ? {
              group_id: data.groupId,
              amount: data.amount,
              status: "pending",
              description: data.description,
              split_rules: {
                splits: data.splits.map((split) => ({
                  user_id: split.userId,
                  amount: split.amount,
                })),
              },
            }
          : null,
    };

    const response = await api.post<Transaction>(
      "/transactions",
      backendPayload,
    );
    return response.data;
  },

  async updateTransaction(id: string, data: UpdateTransactionRequest) {
    // Map frontend data to backend DTO format
    const backendPayload = {
      name: data.name,
      description: data.description,
      currency: data.currency || "BRL",
      kind: data.kind, // DEBIT, CREDIT, TRANSFER, or UNKNOWN
      transacted_at: data.transactedAt, // Already formatted as LocalDate
      amount: data.amount,
      account: {
        id: data.accountId,
      },
      category: data.categoryId
        ? {
            id: data.categoryId,
          }
        : null,

      group_id: data.groupId,
    };

    const response = await api.put<Transaction>(
      `/transactions/${id}`,
      backendPayload,
    );
    return response.data;
  },

  async deleteTransaction(id: string) {
    await api.delete(`/transactions/${id}`);
  },

  async importTransactions(
    data: Array<CreateTransactionRequest>,
  ): Promise<BulkImportResult> {
    // Convert to backend expected snake_case import payload
    const snakeCaseData = data.map((transaction) => ({
      account: { id: transaction.accountId },
      name: transaction.name,
      kind: transaction.kind,
      opts: `importado em ${new Date().toDateString()}`,
      description: transaction.description,
      amount: transaction.amount,
      transacted_at: transaction.transactedAt,
      category: { id: transaction.categoryId },
      currency: transaction.currency,
      // The bulk route reads camelCase `fitId` (stored in transactions.fit_id).
      fitId: transaction.fitId,
    }));

    const response = await api.post<BulkImportResult>("/transactions/bulk", {
      transactions: snakeCaseData,
    });
    return response.data;
  },

  async parseFileImport(request: ImportRequest): Promise<ImportResult> {
    // Convert camelCase to snake_case for backend compatibility
    const snakeCaseRequest = {
      file_content: request.fileContent,
      file_name: request.fileName,
      file_format: request.fileFormat,
      // Without it the server picks the account from the statement.
      ...(request.accountId ? { account_id: request.accountId } : {}),
    };

    const response = await api.post<ImportResult>(
      "/transactions/import",
      snakeCaseRequest,
    );
    return response.data;
  },

  /** Links an OFX statement (by its account_ref hash) to the chosen account. */
  async rememberOfxAccount(
    accountId: string,
    accountRef: string,
  ): Promise<void> {
    await api.post("/transactions/import/account-ref", {
      account_id: accountId,
      account_ref: accountRef,
    });
  },
};
