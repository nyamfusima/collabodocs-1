import { z } from "zod";

export const registrationSchema = z
  .object({
    fullName: z.string().trim().min(1, "Enter your full name.").max(100, "Your name must be 100 characters or fewer."),
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z.string().min(8, "Use a password with at least 8 characters."),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type RegistrationValues = z.input<typeof registrationSchema>;

type RegistrationClient = {
  auth: {
    signUp: (credentials: {
      email: string;
      password: string;
      options: {
        data: { full_name: string };
        emailRedirectTo: string;
      };
    }) => Promise<{
      data: { session: object | null };
      error: { message: string } | null;
    }>;
  };
};

export type RegistrationResult =
  | { status: "invalid"; message: string }
  | { status: "failed"; message: string }
  | { status: "confirmation-required" }
  | { status: "authenticated" };

export async function registerAccount(
  client: RegistrationClient,
  values: RegistrationValues,
  appUrl: string,
): Promise<RegistrationResult> {
  const parsed = registrationSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "invalid", message: parsed.error.issues[0]?.message ?? "Check your registration details." };
  }

  const callbackUrl = new URL("/auth/callback", appUrl).toString();
  const { data, error } = await client.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: callbackUrl,
    },
  });

  if (error) {
    return {
      status: "failed",
      message: "We couldn't complete registration. Please try again or sign in if you already have an account.",
    };
  }

  return data.session ? { status: "authenticated" } : { status: "confirmation-required" };
}
