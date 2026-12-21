"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CloudAlert,
  Download,
  LoaderCircle,
  MessageSquare,
  Printer,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { ShareDialog } from "@/components/sharing/share-dialog";
import { CollaboratorPresence } from "@/components/editor/collaborator-presence";
import { DocumentCommentsDialog } from "@/components/editor/document-comments-dialog";
import { VersionHistoryDialog } from "@/components/editor/version-history-dialog";
import { createAutosaveController, type AutosaveStatus } from "@/lib/editor/autosave";
import { documentToMarkdown, documentToPrintHtml, safeExportFilename } from "@/lib/export/document-export";
import type { DocumentContent, DocumentDetail } from "@/types";

function formatSavedAt(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function DocumentWorkspace({ documentId }: { documentId: string }) {
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [titleSaving, setTitleSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<AutosaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const initialTitle = useRef("");
  const titleSavingRef = useRef(false);
  const autosaveRef = useRef<ReturnType<typeof createAutosaveController> | null>(null);
  const mountedRef = useRef(false);
  const [editorKey, setEditorKey] = useState(0);

  const createAutosave = useCallback(
    (initialContent: DocumentContent) =>
      createAutosaveController({
        initialContent,
        save: async (content, { keepalive }) => {
          const body = JSON.stringify({ content });
          const keepaliveLimit = 60 * 1024;
          const canUseKeepalive = keepalive && new TextEncoder().encode(body).byteLength <= keepaliveLimit;
          const saveResponse = await fetch(`/api/documents/${documentId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: canUseKeepalive,
          });
          const saveBody = await saveResponse.json();
          if (!saveResponse.ok) {
            throw new Error(saveBody.error?.message ?? "Unable to save document");
          }
          if (mountedRef.current) setLastSavedAt(saveBody.data.document.updated_at);
        },
        onStatusChange: (status, error) => {
          setSaveStatus(status);
          setSaveError(error?.message ?? null);
        },
      }),
    [documentId],
  );

  useEffect(() => {
    let active = true;
    mountedRef.current = true;

    async function load() {
      try {
        const response = await fetch(`/api/documents/${documentId}`, { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load document");
        if (!active) return;

        const loadedDocument: DocumentDetail = body.data.document;
        const controller = createAutosave(loadedDocument.content);
        autosaveRef.current = controller;
        setDocument(loadedDocument);
        setTitle(loadedDocument.title);
        initialTitle.current = loadedDocument.title;
        setLastSavedAt(loadedDocument.updated_at);
        setSaveStatus("saved");
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load document");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      mountedRef.current = false;
      autosaveRef.current?.dispose();
      autosaveRef.current = null;
    };
  }, [createAutosave, documentId]);

  const onContentChange = useCallback((content: DocumentContent) => {
    autosaveRef.current?.setContent(content);
  }, []);

  const onContentError = useCallback((message: string) => {
    setSaveError(message);
    setSaveStatus("error");
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const hasUnsavedContent = saveStatus === "unsaved" || saveStatus === "saving";
      const hasUnsavedTitle = title.trim() !== initialTitle.current;
      if (!hasUnsavedContent && !hasUnsavedTitle) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus, title]);

  async function saveTitle() {
    if (!document || titleSavingRef.current || title.trim() === initialTitle.current || !title.trim()) return;
    titleSavingRef.current = true;
    setTitleSaving(true);
    setTitleError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to save title");
      setDocument(body.data.document);
      setTitle(body.data.document.title);
      initialTitle.current = body.data.document.title;
      setLastSavedAt(body.data.document.updated_at);
      setTitleError(null);
    } catch (error) {
      setTitleError(error instanceof Error ? error.message : "Unable to save title");
    } finally {
      titleSavingRef.current = false;
      setTitleSaving(false);
    }
  }

  async function restoreVersion(versionId: string) {
    if (saveStatus !== "saved" || title.trim() !== initialTitle.current) {
      throw new Error("Save or discard your current changes before restoring a version.");
    }

    await autosaveRef.current?.flush();
    const response = await fetch(`/api/documents/${documentId}/versions/${versionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "Unable to restore version");

    const restored: DocumentDetail = body.data.document;
    autosaveRef.current?.dispose();
    autosaveRef.current = createAutosave(restored.content);
    setDocument(restored);
    setTitle(restored.title);
    initialTitle.current = restored.title;
    setLastSavedAt(restored.updated_at);
    setSaveStatus("saved");
    setSaveError(null);
    setEditorKey((current) => current + 1);
    return restored;
  }

  function exportMarkdown() {
    if (!document) return;
    setExportError(null);
    try {
      const blob = new Blob([documentToMarkdown(document.content)], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = safeExportFilename(title, "md");
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      console.error("Markdown export failed", error);
      setExportError("Unable to export Markdown. Please try again.");
    }
  }

  function exportPdf() {
    if (!document) return;
    setExportError(null);
    try {
      const printWindow = window.open("", "_blank");
      if (!printWindow) throw new Error("The browser blocked the print window");
      printWindow.opener = null;
      printWindow.document.open();
      printWindow.document.write(documentToPrintHtml(title, document.content));
      printWindow.document.close();
      printWindow.focus();
      window.setTimeout(() => printWindow.print(), 100);
    } catch (error) {
      console.error("PDF export failed", error);
      setExportError("Unable to open the PDF export. Allow pop-ups and try again.");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1400px] animate-pulse" aria-label="Loading document">
        <div className="bg-muted h-9 w-64 rounded" />
        <div className="bg-muted mt-8 min-h-[min(68dvh,760px)] rounded-lg" />
      </div>
    );
  }

  if (loadError && !document) {
    return (
      <div className="mx-auto w-full max-w-xl py-12 text-center">
        <h1 className="text-xl font-semibold">Document unavailable</h1>
        <p role="alert" className="text-muted-foreground mt-2 text-sm">
          {loadError}
        </p>
        <Button asChild className="mt-6" variant="outline">
          <Link href="/dashboard">
            <ArrowLeft />
            Back to dashboard
          </Link>
        </Button>
      </div>
    );
  }

  if (!document) return null;

  const canEdit = document.permission === "owner" || document.permission === "editor";
  const contentStatusText =
    saveStatus === "saving"
      ? "Saving"
      : saveStatus === "error"
        ? "Save failed"
        : saveStatus === "unsaved"
          ? "Unsaved changes"
          : lastSavedAt
            ? `Saved at ${formatSavedAt(lastSavedAt)}`
            : "Saved";

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-96px)] w-full max-w-[1400px] flex-col lg:min-h-[calc(100dvh-112px)]">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/dashboard"
          className="text-muted-foreground hover:text-foreground focus-visible:outline-ring inline-flex h-9 items-center gap-2 rounded-md text-sm focus-visible:outline-2"
        >
          <ArrowLeft className="size-4" />
          Back to workspace
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <CollaboratorPresence key={document.id} documentId={document.id} permission={document.permission} />
          <span className="text-muted-foreground text-xs">Presence only · edits are not live-synced</span>
          {canEdit && (
            <Button type="button" variant="outline" onClick={() => setHistoryOpen(true)}>
              <BookOpen />
              History
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setCommentsOpen(true)}>
            <MessageSquare />
            Comments
          </Button>
          <Button type="button" variant="outline" onClick={exportMarkdown}>
            <Download />
            Markdown
          </Button>
          <Button type="button" variant="outline" onClick={exportPdf} title="Opens print dialog; choose Save as PDF">
            <Printer />
            PDF
          </Button>
          {document.permission === "owner" && (
            <Button type="button" variant="outline" onClick={() => setSharingOpen(true)}>
              <Share2 />
              Share
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          {canEdit ? (
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => void saveTitle()}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void saveTitle();
                  event.currentTarget.blur();
                }
              }}
              aria-label="Document title"
              maxLength={255}
              className="focus-visible:border-input h-auto border-transparent bg-transparent px-0 text-2xl font-semibold shadow-none focus-visible:px-3"
            />
          ) : (
            <h1 className="truncate text-2xl font-semibold tracking-tight">{title}</h1>
          )}
          <p className="text-muted-foreground mt-1 text-xs">
            {document.permission === "owner"
              ? "Owner"
              : document.permission === "editor"
                ? "Editor access"
                : document.permission === "commenter"
                  ? "Commenter · can comment, cannot edit"
                  : "View only"}
          </p>
        </div>
        <div className="flex min-h-8 items-center gap-2 text-xs" role="status" aria-live="polite">
          {saveStatus === "saving" || titleSaving ? (
            <LoaderCircle className="text-muted-foreground size-4 animate-spin" aria-hidden="true" />
          ) : saveStatus === "error" ? (
            <CloudAlert className="size-4 text-red-600" aria-hidden="true" />
          ) : (
            <Check className="size-4 text-emerald-700" aria-hidden="true" />
          )}
          <span className={saveStatus === "error" ? "text-red-700" : "text-muted-foreground"}>
            {titleSaving ? "Saving title" : contentStatusText}
          </span>
          {saveStatus === "error" && (
            <Button type="button" variant="outline" size="sm" onClick={() => void autosaveRef.current?.flush()}>
              Retry
            </Button>
          )}
        </div>
      </div>

      {saveError && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {saveError}
        </p>
      )}
      {titleError && (
        <p
          role="alert"
          className="mt-3 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <span>{titleError}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void saveTitle()}>
            Retry title
          </Button>
        </p>
      )}
      {exportError && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {exportError}
        </p>
      )}

      <section
        className="bg-surface mt-5 flex min-h-[580px] flex-1 flex-col overflow-hidden rounded-lg border"
        aria-label={canEdit ? "Document editor" : "Read-only document"}
      >
        <TiptapEditor
          key={editorKey}
          content={document.content}
          editable={canEdit}
          onContentChange={onContentChange}
          onContentError={onContentError}
        />
      </section>
      {sharingOpen && (
        <ShareDialog document={{ id: document.id, title: document.title }} onClose={() => setSharingOpen(false)} />
      )}
      {historyOpen && (
        <VersionHistoryDialog
          documentId={document.id}
          canEdit={canEdit}
          onClose={() => setHistoryOpen(false)}
          onRestore={restoreVersion}
        />
      )}
      {commentsOpen && (
        <DocumentCommentsDialog
          documentId={document.id}
          canComment={document.permission !== "viewer"}
          isOwner={document.permission === "owner"}
          onClose={() => setCommentsOpen(false)}
        />
      )}
    </div>
  );
}
