import type { DocumentContent } from "@/types";

export type AutosaveStatus = "saved" | "unsaved" | "saving" | "error";

type SaveDocument = (content: DocumentContent, options: { keepalive: boolean }) => Promise<void>;
type StatusChange = (status: AutosaveStatus, error?: Error) => void;

export function createAutosaveController({
  initialContent,
  save,
  onStatusChange,
  debounceMs = 1000,
}: {
  initialContent: DocumentContent;
  save: SaveDocument;
  onStatusChange: StatusChange;
  debounceMs?: number;
}) {
  let latestContent = initialContent;
  let latestSerialized = JSON.stringify(initialContent);
  let persistedSerialized = latestSerialized;
  let revision = 0;
  let inFlight = false;
  let disposed = false;
  let retryAfterInFlightDispose = false;
  let disposedSaveStarted = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function notify(status: AutosaveStatus, error?: Error) {
    if (!disposed) onStatusChange(status, error);
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function schedule(delay = debounceMs) {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      void saveLatest(false);
    }, delay);
  }

  async function saveLatest(keepalive: boolean) {
    if (inFlight) return;
    if (latestSerialized === persistedSerialized) {
      notify("saved");
      return;
    }

    const snapshot = latestContent;
    const serializedSnapshot = latestSerialized;
    const savedRevision = revision;
    inFlight = true;
    notify("saving");
    let succeeded = false;

    try {
      await save(snapshot, { keepalive });
      persistedSerialized = serializedSnapshot;
      succeeded = true;
      notify(latestSerialized === serializedSnapshot ? "saved" : "unsaved");
    } catch (error) {
      const failure = error instanceof Error ? error : new Error("Unable to save document");
      notify(revision === savedRevision ? "error" : "unsaved", failure);
    } finally {
      inFlight = false;
      if (latestSerialized !== persistedSerialized && timer === null) {
        if (disposed) {
          if (!disposedSaveStarted && (succeeded || revision !== savedRevision || retryAfterInFlightDispose)) {
            disposedSaveStarted = true;
            retryAfterInFlightDispose = false;
            void saveLatest(true);
          }
        } else if (succeeded || revision !== savedRevision) {
          schedule(0);
        }
      }
    }
  }

  return {
    setContent(content: DocumentContent) {
      const serialized = JSON.stringify(content);
      if (serialized === latestSerialized) return;

      latestContent = content;
      latestSerialized = serialized;
      revision += 1;
      notify(latestSerialized === persistedSerialized && !inFlight ? "saved" : "unsaved");
      if (!disposed) schedule();
    },
    flush() {
      clearTimer();
      return saveLatest(false);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimer();
      if (latestSerialized !== persistedSerialized) {
        if (inFlight) {
          retryAfterInFlightDispose = true;
        } else {
          disposedSaveStarted = true;
          void saveLatest(true);
        }
      }
    },
  };
}
