import { z } from "zod";

export class RegistrationCredentialError extends Error {}

export function registrationEmail(login: string): string {
  const email = z.string().trim().email().max(254).safeParse(login);
  if (!email.success) {
    throw new RegistrationCredentialError(
      "Validation error. Enter a valid email address",
    );
  }
  return email.data.toLowerCase();
}

export function assertRegistrationPassword(password: string) {
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  ) {
    throw new RegistrationCredentialError(
      "Validation error. Use at least 8 characters and at most 72 bytes for the password",
    );
  }
}
