"use client";

import { useEffect, useRef, useState } from "react";
import { Clock3, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import type { DocumentDetail, DocumentVersion } from "@/types";

type VersionSummary = Omit<DocumentVersion, "content">;

function formatVersionDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function VersionHistoryDialog({
  documentId,
  canEdit,
  onClose,
  onRestore,
}: {
  documentId: string;
  canEdit: boolean;
  onClose: () => void;
  onRestore: (versionId: string) => Promise<DocumentDetail>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<DocumentVersion | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadVersions() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/documents/${documentId}/versions`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load version history");
        const items: VersionSummary[] = body.data.versions;
        setVersions(items);
        setSelectedId(items[0]?.id ?? null);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load version history");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadVersions();
    return () => controller.abort();
  }, [documentId]);

  useEffect(() => {
    if (!selectedId) return;

    const controller = new AbortController();
    async function loadVersion() {
      setPreviewLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/documents/${documentId}/versions/${selectedId}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load this version");
        setSelectedVersion(body.data.version);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load this version");
          setSelectedVersion(null);
        }
      } finally {
        if (!controller.signal.aborted) setPreviewLoading(false);
      }
    }

    void loadVersion();
    return () => controller.abort();
  }, [documentId, selectedId]);

  async function restore() {
    if (!selectedId || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      await onRestore(selectedId);
      onClose();
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "Unable to restore this version");
    } finally {
      setRestoring(false);
      setConfirmRestore(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="version-history-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="bg-surface text-foreground m-auto h-[min(90vh,850px)] w-[calc(100%-1rem)] max-w-6xl overflow-hidden rounded-xl border p-0 shadow-xl backdrop:bg-black/40"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
          <div>
            <h2 id="version-history-title" className="font-semibold">
              Version history
            </h2>
            <p className="text-muted-foreground text-xs">
              Changes are grouped into snapshots at least five minutes apart.
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close version history">
            <X />
          </Button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(220px,300px)_1fr]">
          <section
            aria-label="Saved versions"
            className="min-h-0 overflow-y-auto border-b p-3 md:border-r md:border-b-0"
          >
            {loading ? (
              <p role="status" className="text-muted-foreground p-3 text-sm">
                Loading versions...
              </p>
            ) : versions.length === 0 ? (
              <p className="text-muted-foreground p-3 text-sm">
                No saved versions yet. A snapshot is created when a document changes.
              </p>
            ) : (
              <ul className="space-y-1">
                {versions.map((version) => (
                  <li key={version.id}>
                    <button
                      type="button"
                      aria-current={selectedId === version.id ? "true" : undefined}
                      onClick={() => {
                        setSelectedId(version.id);
                        setConfirmRestore(false);
                      }}
                      className={`focus-visible:outline-ring w-full rounded-md p-3 text-left focus-visible:outline-2 ${
                        selectedId === version.id ? "bg-accent" : "hover:bg-muted"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Clock3 className="size-4 shrink-0" />
                        <span className="truncate">{version.title}</span>
                      </span>
                      <span className="text-muted-foreground mt-1 block pl-6 text-xs">
                        {formatVersionDate(version.created_at)}
                      </span>
                      <span className="text-muted-foreground block truncate pl-6 text-xs">{version.author_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex min-h-0 flex-col p-3 sm:p-5" aria-label="Version preview">
            {selectedVersion && <h3 className="mb-3 truncate font-medium">{selectedVersion.title}</h3>}
            {previewLoading ? (
              <p role="status" className="text-muted-foreground flex-1 p-3 text-sm">
                Loading preview...
              </p>
            ) : selectedVersion ? (
              <div className="bg-surface min-h-0 flex-1 overflow-y-auto rounded-md border">
                <TiptapEditor
                  content={selectedVersion.content}
                  editable={false}
                  onContentChange={() => undefined}
                  onContentError={() => undefined}
                />
              </div>
            ) : (
              <p className="text-muted-foreground flex-1 p-3 text-sm">
                {loading ? "Loading version history..." : "Select a version to preview it."}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {error}
              </p>
            )}

            {canEdit && selectedVersion && (
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                {confirmRestore ? (
                  <>
                    <span className="text-muted-foreground mr-auto text-sm">Replace the current document?</span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmRestore(false)}
                      disabled={restoring}
                    >
                      Cancel
                    </Button>
                    <Button type="button" onClick={() => void restore()} disabled={restoring}>
                      {restoring ? "Restoring..." : "Confirm restore"}
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="outline" onClick={() => setConfirmRestore(true)}>
                    <RotateCcw />
                    Restore this version
                  </Button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </dialog>
  );
}
