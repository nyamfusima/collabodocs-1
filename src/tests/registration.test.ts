import { describe, expect, it, vi } from "vitest";
import { registerAccount, type RegistrationValues } from "@/lib/auth/registration";

type SignupReply = {
  data: { session: object | null };
  error: { message: string } | null;
};

function makeClient(reply: SignupReply) {
  const signUp = vi.fn(async () => reply);
  return { auth: { signUp } };
}

const validValues: RegistrationValues = {
  fullName: "  Alex Example  ",
  email: "  ALEX@example.com ",
  password: "a-secure-password",
  confirmPassword: "a-secure-password",
};

describe("public registration", () => {
  it("creates an account with normalized values, profile metadata, and the callback URL", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    const result = await registerAccount(client, validValues, "https://collabdocs.example");

    expect(result).toEqual({ status: "confirmation-required" });
    expect(client.auth.signUp).toHaveBeenCalledWith({
      email: "alex@example.com",
      password: "a-secure-password",
      options: {
        data: { full_name: "Alex Example" },
        emailRedirectTo: "https://collabdocs.example/auth/callback",
      },
    });
  });

  it("rejects an invalid email before calling Supabase", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    const result = await registerAccount(client, { ...validValues, email: "not-an-email" }, "http://localhost:3000");

    expect(result).toMatchObject({ status: "invalid", message: "Enter a valid email address." });
    expect(client.auth.signUp).not.toHaveBeenCalled();
  });

  it("uses the local callback origin in development", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    await registerAccount(client, validValues, "http://localhost:3000");

    expect(client.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ emailRedirectTo: "http://localhost:3000/auth/callback" }),
      }),
    );
  });

  it("rejects missing required fields before calling Supabase", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    const result = await registerAccount(
      client,
      { fullName: "", email: "", password: "", confirmPassword: "" },
      "http://localhost:3000",
    );

    expect(result.status).toBe("invalid");
    expect(client.auth.signUp).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords before calling Supabase", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    const result = await registerAccount(
      client,
      { ...validValues, confirmPassword: "a-different-password" },
      "http://localhost:3000",
    );

    expect(result).toMatchObject({ status: "invalid", message: "Passwords do not match." });
    expect(client.auth.signUp).not.toHaveBeenCalled();
  });

  it("enforces the minimum password length before calling Supabase", async () => {
    const client = makeClient({ data: { session: null }, error: null });

    const result = await registerAccount(
      client,
      { ...validValues, password: "short", confirmPassword: "short" },
      "http://localhost:3000",
    );

    expect(result).toMatchObject({ status: "invalid", message: "Use a password with at least 8 characters." });
    expect(client.auth.signUp).not.toHaveBeenCalled();
  });

  it("returns a non-enumerating error when Supabase rejects registration", async () => {
    const client = makeClient({
      data: { session: null },
      error: { message: "User already registered: alex@example.com" },
    });

    const result = await registerAccount(client, validValues, "http://localhost:3000");

    expect(result).toEqual({
      status: "failed",
      message: "We couldn't complete registration. Please try again or sign in if you already have an account.",
    });
    expect(JSON.stringify(result)).not.toContain("alex@example.com");
  });

  it("returns an authenticated result when email confirmation is disabled", async () => {
    const client = makeClient({ data: { session: { access_token: "mock-session" } }, error: null });

    const result = await registerAccount(client, validValues, "http://localhost:3000");

    expect(result).toEqual({ status: "authenticated" });
  });
});
