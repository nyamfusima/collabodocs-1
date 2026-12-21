import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");
const passwordSchema = z.string().min(8, "Use a password with at least 8 characters.");
const passwordUpdateSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type PasswordRecoveryClient = {
  auth: {
    resetPasswordForEmail: (
      email: string,
      options: { redirectTo: string },
    ) => Promise<{ error: { message: string; code?: string } | null }>;
    updateUser: (attributes: { password: string }) => Promise<{ error: { message: string; code?: string } | null }>;
  };
};

export type PasswordRecoveryResult =
  | { status: "invalid"; message: string }
  | { status: "failed"; message: string }
  | { status: "requested" }
  | { status: "updated" };

export async function requestPasswordRecovery(
  client: PasswordRecoveryClient,
  email: string,
  appUrl: string,
): Promise<PasswordRecoveryResult> {
  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedEmail.success) {
    return { status: "invalid", message: parsedEmail.error.issues[0]?.message ?? "Enter a valid email address." };
  }

  const callbackUrl = new URL("/auth/callback", appUrl);
  callbackUrl.searchParams.set("next", "/reset-password");
  const { error } = await client.auth.resetPasswordForEmail(parsedEmail.data, { redirectTo: callbackUrl.toString() });

  if (error) {
    if (
      error.code === "user_not_found" ||
      /user.*(?:not found|does not exist|not registered)|(?:no|not).*user.*(?:found|exist)/i.test(error.message)
    ) {
      return { status: "requested" };
    }
    return { status: "failed", message: "We couldn't process your request. Please try again later." };
  }

  return { status: "requested" };
}

export async function updateAccountPassword(
  client: PasswordRecoveryClient,
  password: string,
  confirmPassword: string,
): Promise<PasswordRecoveryResult> {
  const parsed = passwordUpdateSchema.safeParse({ password, confirmPassword });
  if (!parsed.success) {
    return { status: "invalid", message: parsed.error.issues[0]?.message ?? "Check your password." };
  }

  const { error } = await client.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "failed", message: "We couldn't update your password. Request a new reset link and try again." };
  }

  return { status: "updated" };
}
