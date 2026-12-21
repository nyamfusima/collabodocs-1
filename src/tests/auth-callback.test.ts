import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getPublicEnv: vi.fn(() => ({ NEXT_PUBLIC_APP_URL: "https://collabdocs.example" })),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/env", () => ({ getPublicEnv: mocks.getPublicEnv }));

import { NextRequest } from "next/server";
import { GET } from "@/app/auth/callback/route";

describe("email confirmation callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({
      auth: { exchangeCodeForSession: mocks.exchangeCodeForSession },
    });
  });

  it("exchanges a valid code and redirects to the workspace", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: "mock-session" } },
      error: null,
    });

    const response = await GET(new NextRequest("https://untrusted.example/auth/callback?code=valid-code"));

    expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith("valid-code");
    expect(response.headers.get("location")).toBe("https://collabdocs.example/dashboard");
  });

  it("returns to sign-in when the confirmation link has no code", async () => {
    const response = await GET(new NextRequest("https://untrusted.example/auth/callback"));

    expect(response.headers.get("location")).toBe("https://collabdocs.example/login?confirmation=error");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("returns to sign-in when the code is invalid or expired", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Expired confirmation code" },
    });

    const response = await GET(new NextRequest("https://untrusted.example/auth/callback?code=expired-code"));

    expect(response.headers.get("location")).toBe("https://collabdocs.example/login?confirmation=error");
  });

  it("sends a valid recovery link to the new-password page", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: "mock-session" } },
      error: null,
    });

    const response = await GET(
      new NextRequest("https://untrusted.example/auth/callback?code=recovery-code&next=%2Freset-password"),
    );

    expect(response.headers.get("location")).toBe("https://collabdocs.example/reset-password");
  });

  it("returns expired recovery links to the recovery page", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Expired recovery code" },
    });

    const response = await GET(
      new NextRequest("https://untrusted.example/auth/callback?code=expired-code&next=%2Freset-password"),
    );

    expect(response.headers.get("location")).toBe("https://collabdocs.example/forgot-password?expired=1");
  });

  it("does not allow callback parameters to create an external redirect", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: "mock-session" } },
      error: null,
    });

    const response = await GET(
      new NextRequest("https://untrusted.example/auth/callback?code=valid-code&next=https%3A%2F%2Fevil.example"),
    );

    expect(response.headers.get("location")).toBe("https://collabdocs.example/dashboard");
  });
});
