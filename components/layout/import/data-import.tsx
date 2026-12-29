"use client";

import { AlertCircle, FileText, Upload } from "lucide-react";
import { useState } from "react";
import { type FileRejection, useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAccounts } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import { useIsMobile } from "@/hooks/use-mobile";
import { institutionLabel, useInstitutions } from "@/hooks/use-institutions";
import {
  useBulkCreateTransactions,
  useParseFileImport,
  useRememberOfxAccount,
} from "@/hooks/use-transactions";
import type {
  Category,
  CreateTransactionRequest,
  ImportResult,
  Institution,
  OfxStatementType,
  ParsedTransaction,
  UserAccount,
} from "@/lib/types";
import { transactionKindLabels } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { parseDateOnly } from "@/lib/date-only";
import { validateFile } from "@/lib/file-validation";

type ImportStep = "upload" | "review";

/** A parsed row ready to import; `duplicate` marks one already in the account. */
export type ImportRow = CreateTransactionRequest & { duplicate?: boolean };

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Toast text after a bulk import, e.g. "3 transações importadas, 2 duplicadas ignoradas". */
export function importSummary(count: number, skipped: number): string {
  const imported = plural(
    count,
    "transação importada",
    "transações importadas",
  );
  if (skipped === 0) return imported;
  const ignored = plural(skipped, "duplicada ignorada", "duplicadas ignoradas");
  return count === 0
    ? `Nenhuma transação nova: ${ignored}`
    : `${imported}, ${ignored}`;
}

/** Maps a row from /api/transactions/import to the bulk-create payload row. */
export function toImportRow(
  t: ParsedTransaction,
  accountId: string,
  categoryId: string,
): ImportRow {
  return {
    accountId,
    description: t.description,
    amount: t.amount,
    transactedAt: t.transacted_at,
    kind: t.kind,
    categoryId,
    currency: "BRL", // Default currency for imported transactions
    // The bank's unique id, stored in transactions.fit_id for deduplication.
    fitId: t.fitId,
    duplicate: t.duplicate,
  };
}

/** One uploaded OFX file and the account its rows go to. */
export interface FileImport {
  key: string;
  name: string;
  content: string;
  result: ImportResult;
  /** The account picked for this file, or "" while the user must choose. */
  accountId: string;
  /** Show every account in the picker, not only the matching ones. */
  showAll: boolean;
  /** Re-reading the file for the newly picked account. */
  reparsing: boolean;
  /** The account the server flagged duplicates for, if any. */
  checkedAccountId: string | null;
}

/** Duplicate flags are only known for the account the server checked. */
export function duplicatesKnown(file: FileImport): boolean {
  return !!file.accountId && file.checkedAccountId === file.accountId;
}

/**
 * Every row with its file's current account and the chosen category. A
 * duplicate flag counts only once the server checked that same account.
 */
export function reviewRows(
  files: FileImport[],
  categoryId: string,
): ImportRow[] {
  return files.flatMap((file) =>
    file.result.transactions.map((t) => ({
      ...toImportRow(t, file.accountId, categoryId),
      duplicate: duplicatesKnown(file) ? t.duplicate : false,
    })),
  );
}

/** Rows to send to the bulk route: those whose file has an account. */
export function rowsForImport(
  files: FileImport[],
  categoryId: string,
): ImportRow[] {
  return reviewRows(
    files.filter((f) => f.accountId),
    categoryId,
  );
}

/**
 * Statements to link to their account after a successful import: only when
 * the user picked the account (not already remembered), and never when two
 * files with the same statement went to different accounts.
 */
export function refsToRemember(
  files: FileImport[],
): { accountId: string; accountRef: string }[] {
  const byRef = new Map<string, Set<string>>();
  for (const file of files) {
    const ref = file.result.detection?.account_ref;
    if (!ref || !file.accountId) continue;
    const accounts = byRef.get(ref) ?? new Set<string>();
    accounts.add(file.accountId);
    byRef.set(ref, accounts);
  }
  const out: { accountId: string; accountRef: string }[] = [];
  for (const [ref, accounts] of byRef) {
    if (accounts.size !== 1) continue;
    const [accountId] = accounts;
    const alreadyLinked = files.some(
      (f) =>
        f.result.detection?.account_ref === ref &&
        f.result.detection.match.reason === "remembered" &&
        f.result.detection.match.account_id === accountId,
    );
    if (!alreadyLinked) out.push({ accountId, accountRef: ref });
  }
  return out;
}

const statementLabels: Record<OfxStatementType, string> = {
  BANK: "Extrato de conta",
  CREDIT_CARD: "Fatura do cartão",
};

// Statistics Card Component
function StatCard({
  value,
  label,
  variant = "default",
}: {
  value: number;
  label: string;
  variant?: "default" | "success" | "error" | "warning";
}) {
  const colors = {
    default: "bg-blue-50 text-blue-600",
    success: "bg-green-50 text-green-600",
    error: "bg-red-50 text-red-600",
    warning: "bg-amber-50 text-amber-600",
  };

  return (
    <div className={cn("text-center p-4 rounded-lg", colors[variant])}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-sm text-gray-600">{label}</div>
    </div>
  );
}

// Account picker for one file
function FileAccountPicker({
  file,
  accounts,
  institutions,
  onPick,
  onShowAll,
}: {
  file: FileImport;
  accounts: UserAccount[];
  institutions: Institution[];
  onPick: (accountId: string) => void;
  onShowAll: () => void;
}) {
  const detection = file.result.detection;
  const match = detection?.match;
  const bank = detection?.bank_code
    ? institutions.find((i) => i.code === detection.bank_code)
    : undefined;

  const narrowed =
    !file.showAll &&
    match &&
    match.reason !== "none" &&
    match.reason !== "chosen";
  const options = narrowed
    ? accounts.filter(
        (a) => match.candidate_ids.includes(a.id) || a.id === file.accountId,
      )
    : accounts;

  let hint: string | null = null;
  if (!file.accountId) {
    hint =
      match?.reason === "several" && !file.showAll
        ? `Encontrei ${match.candidate_ids.length} contas desse banco. Escolha qual é.`
        : "Não reconheci a conta deste arquivo. Escolha uma.";
  } else if (
    match?.reason === "remembered" &&
    file.accountId === match.account_id
  ) {
    hint = "Mesma conta da última importação deste extrato.";
  }

  return (
    <div className="space-y-2 rounded-md border p-3" data-testid="import-file">
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="h-4 w-4" />
        <Badge variant="outline">{file.name}</Badge>
        <Badge variant="secondary">
          {bank ? institutionLabel(bank) : "Banco não reconhecido"}
        </Badge>
        {detection && (
          <Badge variant="secondary">
            {statementLabels[detection.statement]}
          </Badge>
        )}
      </div>
      <Select
        value={file.accountId}
        onValueChange={onPick}
        disabled={file.reparsing}
      >
        <SelectTrigger aria-label={`Conta para ${file.name}`}>
          <SelectValue placeholder="Selecione uma conta" />
        </SelectTrigger>
        <SelectContent>
          {options.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.identification}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {hint && <span>{hint}</span>}
        {narrowed && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={onShowAll}
          >
            Ver todas as contas
          </Button>
        )}
        {file.reparsing && <span>Conferindo duplicadas...</span>}
      </div>
    </div>
  );
}

// Review Table Component
export function ReviewTable({
  transactions,
  categories,
}: {
  transactions: ImportRow[];
  categories?: Category[];
}) {
  const getCategoryName = (id?: string) => {
    if (!id) return "Desconhecido";
    const category = categories?.find((c) => c.id === id);
    return category?.name || "Desconhecido";
  };
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(amount);
  };

  const formatDate = (date: string) => {
    if (!date) return "Data Inválida";
    // "2026-12-01T00:00:00-03:00" -> 01/12/2026. Read the calendar part as a
    // local date: `new Date("2026-12-01")` is UTC midnight, i.e. 30/11 in
    // São Paulo.
    return parseDateOnly(date.split("T")[0]).toLocaleDateString("pt-BR");
  };

  const formatTime = (date: string) => {
    if (!date) return "--:--";

    if (date.includes("T")) {
      const timePart = date.split("T")[1].substring(0, 5);
      return timePart;
    }
    return "--:--";
  };

  const getKindBadge = (kind: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive"> = {
      CREDIT: "default",
      DEBIT: "destructive",
      TRANSFER: "secondary",
    };
    return (
      <Badge variant={variants[kind] || "secondary"}>
        {transactionKindLabels[kind] ?? kind}
      </Badge>
    );
  };

  return (
    <div className="overflow-auto rounded-md border max-h-[400px]">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tipo</TableHead>
            <TableHead>Descrição</TableHead>
            <TableHead>Categoria</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead>Data</TableHead>
            <TableHead>Hora</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.map((transaction, index) => (
            <TableRow
              key={index}
              className={cn(transaction.duplicate && "opacity-60")}
            >
              <TableCell>{getKindBadge(transaction.kind)}</TableCell>
              <TableCell className="max-w-md truncate">
                {transaction.duplicate && (
                  <Badge variant="outline" className="mr-2">
                    Duplicada
                  </Badge>
                )}
                {transaction.description}
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="font-normal">
                  {getCategoryName(transaction.categoryId)}
                </Badge>
              </TableCell>
              <TableCell className="text-right font-mono">
                {formatCurrency(transaction.amount)}
              </TableCell>
              <TableCell>{formatDate(transaction.transactedAt)}</TableCell>
              <TableCell className="font-mono text-xs">
                {formatTime(transaction.transactedAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// Main Component
export function DataImport() {
  const [currentStep, setCurrentStep] = useState<ImportStep>("upload");
  const [files, setFiles] = useState<FileImport[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    "c0000000-0000-0000-0000-000000000002", // Default to "Desconhecido"
  );
  const [isProcessing, setIsProcessing] = useState(false);
  /** Saving the account picks after a successful import. */
  const [isFinishing, setIsFinishing] = useState(false);

  const { data: accountsData } = useAccounts({ sort: ["identification,asc"] });
  const { data: institutionsData } = useInstitutions();
  const { data: categoriesData } = useCategories();
  const parseFileMutation = useParseFileImport();
  const importMutation = useBulkCreateTransactions();
  const rememberMutation = useRememberOfxAccount();
  const isMobile = useIsMobile();

  const transactions = rowsForImport(files, selectedCategoryId);
  const duplicateCount = transactions.filter((t) => t.duplicate).length;
  const newCount = transactions.length - duplicateCount;
  const filesWithRows = files.filter((f) => f.result.transactions.length > 0);
  const missingAccount = filesWithRows.some((f) => !f.accountId);
  const reparsing = files.some((f) => f.reparsing);
  const allRows = files.reduce((n, f) => n + f.result.transactions.length, 0);
  const stats = files.reduce(
    (acc, f) => ({
      total: acc.total + f.result.statistics.totalRecords,
      ok: acc.ok + f.result.statistics.successfulRecords,
      failed: acc.failed + f.result.statistics.failedRecords,
    }),
    { total: 0, ok: 0, failed: 0 },
  );
  const errors = files.flatMap((f) => f.result.errors);

  const reset = () => {
    setCurrentStep("upload");
    setFiles([]);
    setIsProcessing(false);
    setIsFinishing(false);
  };

  const updateFile = (key: string, change: Partial<FileImport>) => {
    setFiles((current) =>
      current.map((f) => (f.key === key ? { ...f, ...change } : f)),
    );
  };

  const processFiles = async (filesToProcess: File[]) => {
    setIsProcessing(true);

    try {
      const parsed: FileImport[] = [];
      let failed = 0;

      for (const [index, file] of filesToProcess.entries()) {
        const content = await file.text();
        try {
          // No account: the server reads the statement and picks it.
          const result = await parseFileMutation.mutateAsync({
            fileContent: content,
            fileName: file.name,
            fileFormat: "ofx",
          });
          parsed.push({
            key: `${index}-${file.name}`,
            name: file.name,
            content,
            result,
            accountId: result.detection?.match.account_id ?? "",
            showAll: false,
            reparsing: false,
            checkedAccountId: result.detection?.match.account_id ?? null,
          });
        } catch (error) {
          console.error(`Failed to parse ${file.name}:`, error);
          toast.error(`Falha ao processar ${file.name}`);
          failed += 1;
        }
      }

      const rows = parsed.reduce((n, f) => n + f.result.transactions.length, 0);
      if (rows > 0) {
        setFiles(parsed);
        setCurrentStep("review");
        toast.success(
          `${rows} transações prontas para revisão${
            failed > 0 ? ` (${failed} arquivo(s) com erro)` : ""
          }`,
        );
      } else {
        toast.error("Nenhuma transação encontrada nos arquivos");
      }
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar arquivos");
    } finally {
      setIsProcessing(false);
    }
  };

  /** The user picked an account: re-read the file to flag its duplicates. */
  const pickAccount = async (file: FileImport, accountId: string) => {
    if (accountId === file.accountId) return;
    updateFile(file.key, { accountId, reparsing: true });
    try {
      const result = await parseFileMutation.mutateAsync({
        fileContent: file.content,
        fileName: file.name,
        fileFormat: "ofx",
        accountId,
      });
      // Keep what the server first detected (options, hints, whether it was
      // remembered); take the rows and duplicate flags for this account.
      setFiles((current) =>
        current.map((f) =>
          f.key === file.key && f.accountId === accountId
            ? {
                ...f,
                reparsing: false,
                checkedAccountId: accountId,
                result: { ...result, detection: f.result.detection },
              }
            : f,
        ),
      );
    } catch (error) {
      console.error(error);
      toast.error(`Falha ao conferir ${file.name} nessa conta`);
      updateFile(file.key, { accountId: "", reparsing: false });
    }
  };

  const onDrop = async (
    acceptedFiles: File[],
    rejectedFiles: FileRejection[],
  ) => {
    if (rejectedFiles.length > 0) {
      toast.error("Arquivo rejeitado. Por favor, selecione arquivos OFX.");
      return;
    }

    if (acceptedFiles.length === 0) {
      return;
    }

    const validFiles = acceptedFiles.filter((file) => {
      const validation = validateFile(file, file.name);
      if (!validation.isValid) {
        toast.error(validation.error || "Tipo de arquivo não suportado");
        return false;
      }

      if (!file.name.toLowerCase().endsWith(".ofx")) {
        toast.error(`${file.name}: Apenas arquivos OFX são suportados`);
        return false;
      }

      return true;
    });

    if (validFiles.length === 0) {
      return;
    }

    await processFiles(validFiles);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: isMobile
      ? undefined
      : {
          "application/x-ofx": [".ofx"],
          "text/plain": [".ofx"],
          "application/octet-stream": [".ofx"],
        },
    maxFiles: 10,
    multiple: true,
    disabled: isProcessing,
  });

  const handleConfirmImport = () => {
    const toRemember = refsToRemember(files);
    importMutation.mutate(transactions, {
      onSuccess: async (result) => {
        const count = result?.count ?? 0;
        const skipped = result?.skipped ?? 0;
        if (skipped > 0) {
          toast.success(importSummary(count, skipped));
        } else {
          toast.success("Transações importadas com sucesso!");
        }
        setIsFinishing(true);
        // Remember the picks before leaving, so the next import of these
        // statements picks the same accounts. The import already succeeded,
        // so a failure here is only logged.
        await Promise.allSettled(
          toRemember.map((link) => rememberMutation.mutateAsync(link)),
        ).then((results) => {
          for (const r of results) {
            if (r.status === "rejected") {
              console.warn("Could not remember the OFX account", r.reason);
            }
          }
        });
        reset();
      },
      onError: (error) => {
        toast.error("Falha ao importar transações");
        console.error(error);
      },
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Importar Transações</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Category Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Categoria Padrão</label>
          <Select
            value={selectedCategoryId}
            onValueChange={setSelectedCategoryId}
            disabled={currentStep === "review"}
          >
            <SelectTrigger>
              <SelectValue placeholder="Selecione uma categoria" />
            </SelectTrigger>
            <SelectContent>
              {categoriesData?.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Upload Step */}
        {currentStep === "upload" && (
          <div
            {...getRootProps()}
            className={cn(
              "border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors space-y-4",
              isDragActive
                ? "border-primary bg-primary/5"
                : "border-border hover:border-primary/50",
            )}
          >
            <input {...getInputProps()} />
            <div className="flex justify-center">
              <Upload className="h-16 w-16 text-primary" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-semibold">
                {isDragActive
                  ? "Solte os arquivos aqui"
                  : isMobile
                    ? "Toque para selecionar arquivos OFX"
                    : "Arraste arquivos OFX ou clique para selecionar"}
              </h3>
              <p className="text-sm text-muted-foreground">
                Suporte para múltiplos arquivos • Formato: .ofx
              </p>
              <p className="text-xs text-muted-foreground">
                A conta de cada arquivo é escolhida pelo banco e pelo tipo do
                extrato. Você confere antes de importar.
              </p>
            </div>
            {!isProcessing && (
              <Button size="lg" type="button">
                <Upload className="mr-2 h-4 w-4" />
                Selecionar Arquivos
              </Button>
            )}
            {isProcessing && (
              <div className="flex items-center justify-center gap-2 text-primary">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
                <span>Processando...</span>
              </div>
            )}
          </div>
        )}

        {/* Review Step */}
        {currentStep === "review" && (
          <div className="space-y-6">
            {/* One account per file */}
            <div className="space-y-3">
              <h3 className="font-semibold">Conta de cada arquivo</h3>
              {files.map((file) => (
                <FileAccountPicker
                  key={file.key}
                  file={file}
                  accounts={accountsData ?? []}
                  institutions={institutionsData ?? []}
                  onPick={(accountId) => void pickAccount(file, accountId)}
                  onShowAll={() => updateFile(file.key, { showAll: true })}
                />
              ))}
            </div>

            {/* Statistics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <StatCard value={stats.total} label="Total" variant="default" />
              <StatCard value={stats.ok} label="Sucesso" variant="success" />
              <StatCard value={stats.failed} label="Erros" variant="error" />
              <StatCard
                value={duplicateCount}
                label="Duplicadas"
                variant="warning"
              />
            </div>

            {duplicateCount > 0 && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {duplicateCount === 1
                    ? "1 transação já foi importada nesta conta e será ignorada."
                    : `${duplicateCount} transações já foram importadas nesta conta e serão ignoradas.`}
                </AlertDescription>
              </Alert>
            )}

            {/* Errors */}
            {errors.length > 0 && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <div className="font-semibold mb-2">
                    {errors.length} erro(s) encontrado(s):
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {/* Transactions Table */}
            <div>
              <h3 className="text-lg font-semibold mb-4">
                Transações a Importar ({allRows})
              </h3>
              <ReviewTable
                transactions={reviewRows(files, selectedCategoryId)}
                categories={categoriesData}
              />
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={reset}>
                Cancelar
              </Button>
              <Button
                onClick={handleConfirmImport}
                disabled={
                  importMutation.isPending ||
                  isFinishing ||
                  missingAccount ||
                  reparsing ||
                  newCount === 0
                }
              >
                {importMutation.isPending || isFinishing
                  ? "Importando..."
                  : missingAccount
                    ? "Escolha a conta de cada arquivo"
                    : newCount === 0
                      ? "Nenhuma transação nova"
                      : `Importar ${newCount} Transações`}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
