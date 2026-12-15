export enum ErrorType {
  NETWORK = "network",
  AUTHENTICATION = "authentication",
  AUTHORIZATION = "authorization",
  VALIDATION = "validation",
  SERVER = "server",
  TIMEOUT = "timeout",
  RATE_LIMIT = "rate_limit",
  MAINTENANCE = "maintenance",
  UNKNOWN = "unknown",
}

export enum ErrorSeverity {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical",
}

export interface ApiError {
  type: ErrorType;
  severity: ErrorSeverity;
  message: string;
  status?: number;
  code?: string;
  retryable: boolean;
  userActionable: boolean;
  timestamp: Date;
  requestId?: string;
  context?: ErrorContext;
}

export interface ErrorContext {
  url?: string;
  method?: string;
  userId?: string;
  component?: string;
  action?: string;
}

export const classifyError = (
  error: unknown,
  context?: ErrorContext,
): ApiError => {
  const timestamp = new Date();
  const baseError: ApiError = {
    type: ErrorType.UNKNOWN,
    severity: ErrorSeverity.MEDIUM,
    message: "Ocorreu um erro inesperado. Tente novamente em alguns instantes.",
    retryable: false,
    userActionable: false,
    timestamp,
    context,
  };

  // Type guard for error object
  const isErrorObject = (
    err: unknown,
  ): err is {
    code?: string;
    message?: string;
    response?: { status?: number };
  } => {
    return typeof err === "object" && err !== null;
  };

  if (!isErrorObject(error)) {
    return baseError;
  }

  // Network errors
  if (error.code === "ECONNABORTED" || error.message?.includes("timeout")) {
    return {
      ...baseError,
      type: ErrorType.TIMEOUT,
      severity: ErrorSeverity.MEDIUM,
      message:
        "A solicitação demorou demais. Verifique sua conexão e tente novamente.",
      retryable: true,
      userActionable: true,
    };
  }

  if (error.code === "ERR_NETWORK" || error.message?.includes("network")) {
    return {
      ...baseError,
      type: ErrorType.NETWORK,
      severity: ErrorSeverity.HIGH,
      message:
        "Não foi possível conectar. Verifique sua internet e tente novamente.",
      retryable: true,
      userActionable: true,
    };
  }

  // HTTP status errors
  if (error.response?.status) {
    const status = error.response.status;

    switch (status) {
      case 401:
        return {
          ...baseError,
          type: ErrorType.AUTHENTICATION,
          severity: ErrorSeverity.HIGH,
          message: "Sua sessão expirou. Entre novamente.",
          status,
          retryable: false,
          userActionable: true,
        };

      case 403:
        return {
          ...baseError,
          type: ErrorType.AUTHORIZATION,
          severity: ErrorSeverity.MEDIUM,
          message: "Você não tem permissão para realizar esta ação.",
          status,
          retryable: false,
          userActionable: true,
        };

      case 404:
        return {
          ...baseError,
          type: ErrorType.SERVER,
          severity: ErrorSeverity.MEDIUM,
          message: "O recurso solicitado não foi encontrado.",
          status,
          retryable: false,
          userActionable: false,
        };

      case 422:
        return {
          ...baseError,
          type: ErrorType.VALIDATION,
          severity: ErrorSeverity.LOW,
          message: "Verifique os dados informados e tente novamente.",
          status,
          retryable: false,
          userActionable: true,
        };

      case 429:
        return {
          ...baseError,
          type: ErrorType.RATE_LIMIT,
          severity: ErrorSeverity.MEDIUM,
          message:
            "Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.",
          status,
          retryable: true,
          userActionable: true,
        };

      case 503:
        return {
          ...baseError,
          type: ErrorType.MAINTENANCE,
          severity: ErrorSeverity.HIGH,
          message:
            "O serviço está temporariamente indisponível. Tente novamente mais tarde.",
          status,
          retryable: true,
          userActionable: false,
        };

      default:
        if (status >= 500) {
          return {
            ...baseError,
            type: ErrorType.SERVER,
            severity: ErrorSeverity.HIGH,
            message: "Erro no servidor. Tente novamente mais tarde.",
            status,
            retryable: true,
            userActionable: false,
          };
        }
    }
  }

  return baseError;
};
