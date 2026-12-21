import { describe, expect, it, vi } from "vitest";
import { requestPasswordRecovery, updateAccountPassword } from "@/lib/auth/password-recovery";

type RecoveryError = { message: string } | null;

function makeClient(recoveryError: RecoveryError = null, updateError: RecoveryError = null) {
  const resetPasswordForEmail = vi.fn(async () => ({ error: recoveryError }));
  const updateUser = vi.fn(async () => ({ error: updateError }));
  return { auth: { resetPasswordForEmail, updateUser } };
}

describe("password recovery", () => {
  it("requests reset for the normalized email with an internal recovery callback", async () => {
    const client = makeClient();

    const result = await requestPasswordRecovery(client, "  USER@Example.com ", "https://collabdocs.example");

    expect(result).toEqual({ status: "requested" });
    expect(client.auth.resetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: "https://collabdocs.example/auth/callback?next=%2Freset-password",
    });
  });

  it("rejects malformed email without calling Supabase", async () => {
    const client = makeClient();

    const result = await requestPasswordRecovery(client, "invalid", "http://localhost:3000");

    expect(result).toMatchObject({ status: "invalid", message: "Enter a valid email address." });
    expect(client.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("does not distinguish a missing account in the recovery response", async () => {
    const client = makeClient({ message: "No user found for user@example.com" });

    const result = await requestPasswordRecovery(client, "user@example.com", "http://localhost:3000");

    expect(result).toEqual({ status: "requested" });
    expect(JSON.stringify(result)).not.toContain("user@example.com");
  });

  it("rejects mismatched and too-short new passwords without calling Supabase", async () => {
    const client = makeClient();

    const mismatch = await updateAccountPassword(client, "a-secure-password", "another-password");
    const tooShort = await updateAccountPassword(client, "short", "short");

    expect(mismatch).toMatchObject({ status: "invalid", message: "Passwords do not match." });
    expect(tooShort).toMatchObject({ status: "invalid", message: "Use a password with at least 8 characters." });
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it("updates only the authenticated user's password", async () => {
    const client = makeClient();

    const result = await updateAccountPassword(client, "a-secure-password", "a-secure-password");

    expect(result).toEqual({ status: "updated" });
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: "a-secure-password" });
  });

  it("returns a useful generic error when Supabase rejects the password update", async () => {
    const client = makeClient(null, { message: "Recovery session expired" });

    const result = await updateAccountPassword(client, "a-secure-password", "a-secure-password");

    expect(result).toEqual({
      status: "failed",
      message: "We couldn't update your password. Request a new reset link and try again.",
    });
  });
});
