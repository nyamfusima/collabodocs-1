import { afterEach, describe, expect, it, vi } from "vitest";
import { createAutosaveController } from "@/lib/editor/autosave";
import type { DocumentContent } from "@/types";

const initial: DocumentContent = { type: "doc", content: [] };
const content = (text: string): DocumentContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("document autosave", () => {
  it("debounces changes and saves the latest edit after an earlier request completes", async () => {
    vi.useFakeTimers();
    const firstSave = deferred<void>();
    const saves: DocumentContent[] = [];
    const statuses: string[] = [];
    const save = vi.fn((value: DocumentContent) => {
      saves.push(value);
      return saves.length === 1 ? firstSave.promise : Promise.resolve();
    });
    const controller = createAutosaveController({
      initialContent: initial,
      save,
      onStatusChange: (status) => statuses.push(status),
      debounceMs: 1000,
    });

    controller.setContent(content("first"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(saves[0]).toEqual(content("first"));

    controller.setContent(content("latest"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    firstSave.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(save).toHaveBeenCalledTimes(2);
    expect(saves[1]).toEqual(content("latest"));
    expect(statuses[statuses.length - 1]).toBe("saved");
    controller.dispose();
  });

  it("does not write when the document content is unchanged", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createAutosaveController({
      initialContent: initial,
      save,
      onStatusChange: vi.fn(),
    });

    controller.setContent({ type: "doc", content: [] });
    await vi.advanceTimersByTimeAsync(1500);

    expect(save).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("retries a failed in-flight save once with keepalive when disposed", async () => {
    vi.useFakeTimers();
    const firstSave = deferred<void>();
    const saveRequests: Array<{ value: DocumentContent; keepalive: boolean }> = [];
    const save = vi.fn((value: DocumentContent, options: { keepalive: boolean }) => {
      saveRequests.push({ value, keepalive: options.keepalive });
      return saveRequests.length === 1 ? firstSave.promise : Promise.resolve();
    });
    const controller = createAutosaveController({
      initialContent: initial,
      save,
      onStatusChange: vi.fn(),
      debounceMs: 1000,
    });

    controller.setContent(content("final"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);

    controller.dispose();
    firstSave.reject(new Error("network failure"));
    await vi.advanceTimersByTimeAsync(0);

    expect(save).toHaveBeenCalledTimes(2);
    expect(saveRequests[1]).toEqual({ value: content("final"), keepalive: true });
  });
});
