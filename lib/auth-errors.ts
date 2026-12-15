/**
 * Supabase Auth returns English messages ("Invalid login credentials", ...).
 * The auth forms show them to Brazilian users, so translate the common ones by
 * error `code` (stable) or, for older servers, by message, with a generic
 * Portuguese fallback that never leaks the English text.
 */

export const AUTH_ERROR_FALLBACK =
  "Ocorreu um erro inesperado. Tente novamente em alguns instantes.";

const INVALID_CREDENTIALS = "E-mail ou senha incorretos.";
const EMAIL_NOT_CONFIRMED =
  "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.";
const USER_ALREADY_EXISTS = "Já existe uma conta cadastrada com este e-mail.";
const RATE_LIMIT =
  "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
const WEAK_PASSWORD =
  "A senha é muito fraca. Use pelo menos 6 caracteres, misturando letras e números.";
const SAME_PASSWORD = "A nova senha deve ser diferente da senha atual.";
const INVALID_EMAIL = "Informe um endereço de e-mail válido.";
const SIGNUP_DISABLED = "Novos cadastros estão desativados no momento.";
const SESSION_EXPIRED = "Sua sessão expirou. Entre novamente.";
const NETWORK = "Não foi possível conectar. Verifique sua internet e tente novamente.";

const BY_CODE: Record<string, string> = {
  invalid_credentials: INVALID_CREDENTIALS,
  email_not_confirmed: EMAIL_NOT_CONFIRMED,
  user_already_exists: USER_ALREADY_EXISTS,
  email_exists: USER_ALREADY_EXISTS,
  over_request_rate_limit: RATE_LIMIT,
  over_email_send_rate_limit: RATE_LIMIT,
  over_sms_send_rate_limit: RATE_LIMIT,
  weak_password: WEAK_PASSWORD,
  same_password: SAME_PASSWORD,
  email_address_invalid: INVALID_EMAIL,
  validation_failed: INVALID_EMAIL,
  signup_disabled: SIGNUP_DISABLED,
  email_provider_disabled: SIGNUP_DISABLED,
  session_expired: SESSION_EXPIRED,
  session_not_found: SESSION_EXPIRED,
  refresh_token_not_found: SESSION_EXPIRED,
};

const BY_MESSAGE: Array<[RegExp, string]> = [
  [/invalid login credentials|invalid credentials/i, INVALID_CREDENTIALS],
  [/email not confirmed/i, EMAIL_NOT_CONFIRMED],
  [/already (been )?registered|already exists/i, USER_ALREADY_EXISTS],
  [/rate limit|too many requests|security purposes/i, RATE_LIMIT],
  [/password should|weak password|password is too weak/i, WEAK_PASSWORD],
  [/should be different from the old password/i, SAME_PASSWORD],
  [/invalid email|email address .* is invalid/i, INVALID_EMAIL],
  [/signups? not allowed|signups? (are )?disabled/i, SIGNUP_DISABLED],
  [/failed to fetch|network ?error|load failed/i, NETWORK],
];

export function getAuthErrorMessage(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return AUTH_ERROR_FALLBACK;
  }

  const { code, status, message } = error as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };

  if (typeof code === "string" && BY_CODE[code]) {
    return BY_CODE[code];
  }

  if (typeof message === "string") {
    const match = BY_MESSAGE.find(([pattern]) => pattern.test(message));
    if (match) return match[1];
  }

  if (status === 429) {
    return RATE_LIMIT;
  }

  return AUTH_ERROR_FALLBACK;
}
