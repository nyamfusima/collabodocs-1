import { describe, expect, it } from "vitest";
import { getActivePresence } from "@/lib/realtime/presence";

describe("collaborator presence", () => {
  it("deduplicates users across tabs and expires stale or invalid entries", () => {
    const state = {
      "user-a": [
        { presence_ref: "1", userId: "user-a", label: "Alex", seenAt: 9_950 },
        { presence_ref: "2", userId: "user-a", label: "Alex", seenAt: 9_990 },
      ],
      "user-b": [{ presence_ref: "3", userId: "user-b", label: "Bea", seenAt: 8_000 }],
      "user-c": [{ presence_ref: "4", userId: "user-c", label: "Future", seenAt: 10_100 }],
    };

    expect(getActivePresence(state, "user-a", 10_000, 1_000)).toEqual([
      { userId: "user-a", label: "Alex", seenAt: 9_990, self: true },
    ]);
  });
});
