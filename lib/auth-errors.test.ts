import { describe, expect, it } from "vitest";

import { AUTH_ERROR_FALLBACK, getAuthErrorMessage } from "./auth-errors";

describe("getAuthErrorMessage", () => {
  it.each([
    [
      { code: "invalid_credentials", message: "Invalid login credentials" },
      "E-mail ou senha incorretos.",
    ],
    [
      { code: "email_not_confirmed", message: "Email not confirmed" },
      "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.",
    ],
    [
      { code: "user_already_exists", message: "User already registered" },
      "Já existe uma conta cadastrada com este e-mail.",
    ],
    [
      {
        code: "over_email_send_rate_limit",
        message: "email rate limit exceeded",
      },
      "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
    ],
    [
      {
        code: "weak_password",
        message: "Password should be at least 6 characters.",
      },
      "A senha é muito fraca. Use pelo menos 6 caracteres, misturando letras e números.",
    ],
  ])("translates %o by code", (error, expected) => {
    expect(getAuthErrorMessage(error)).toBe(expected);
  });

  it.each([
    ["Invalid login credentials", "E-mail ou senha incorretos."],
    ["User already registered", "Já existe uma conta cadastrada com este e-mail."],
    [
      "For security purposes, you can only request this after 42 seconds.",
      "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
    ],
    [
      "Password should be at least 6 characters.",
      "A senha é muito fraca. Use pelo menos 6 caracteres, misturando letras e números.",
    ],
  ])("translates the message %s when there is no code", (message, expected) => {
    expect(getAuthErrorMessage(new Error(message))).toBe(expected);
  });

  it("maps HTTP 429 to the rate limit message", () => {
    expect(getAuthErrorMessage({ status: 429, message: "?" })).toMatch(
      /muitas tentativas/i,
    );
  });

  it("falls back to a generic Portuguese message instead of English text", () => {
    expect(
      getAuthErrorMessage(new Error("Something unexpected happened")),
    ).toBe(AUTH_ERROR_FALLBACK);
    expect(getAuthErrorMessage("boom")).toBe(AUTH_ERROR_FALLBACK);
    expect(getAuthErrorMessage(null)).toBe(AUTH_ERROR_FALLBACK);
  });
});
