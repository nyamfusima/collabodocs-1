"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownUp,
  FileText,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseDocumentImport } from "@/lib/import/document-import";
import type { DocumentListItem } from "@/types";

type Filter = "all" | "owned" | "shared";
type Sort = "updated" | "title";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatModified(value: string) {
  const date = new Date(value);
  const now = Date.now();
  const diff = Math.max(0, now - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

export function DocumentDashboard({ initialFilter }: { initialFilter: Filter }) {
  const router = useRouter();
  // The URL (?filter=) is the source of truth so sidebar links and the filter tabs stay in sync.
  const filter = initialFilter;
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [renameDocument, setRenameDocument] = useState<DocumentListItem | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [deleteDocument, setDeleteDocument] = useState<DocumentListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const creationInFlight = useRef(false);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timeout = window.setTimeout(
      async () => {
        setLoading(true);
        setError(null);
        try {
          const params = new URLSearchParams({ filter });
          if (search.trim()) params.set("search", search.trim());
          const response = await fetch(`/api/documents?${params.toString()}`, { cache: "no-store" });
          const body = await response.json();
          if (!response.ok) throw new Error(body.error?.message ?? "Unable to load documents");
          setDocuments(body.data.documents);
        } catch (loadError) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load documents");
        } finally {
          setLoading(false);
        }
      },
      search ? 250 : 0,
    );

    return () => window.clearTimeout(timeout);
  }, [filter, search]);

  function changeFilter(nextFilter: Filter) {
    const params = nextFilter === "all" ? "" : `?filter=${nextFilter}`;
    router.replace(`/dashboard${params}`);
  }

  async function createDocument() {
    if (creationInFlight.current) return;
    creationInFlight.current = true;
    setCreating(true);
    setError(null);

    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to create document");
      router.push(`/documents/${body.data.document.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create document");
      setCreating(false);
      creationInFlight.current = false;
    }
  }

  async function importDocument(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || creationInFlight.current) return;

    setSelectedFileName(file.name);
    setSuccess(null);
    setError(null);
    creationInFlight.current = true;
    setImporting(true);

    try {
      const imported = await parseDocumentImport(file);
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(imported),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to import document");

      setSuccess(`“${file.name}” imported. Opening document...`);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      router.push(`/documents/${body.data.document.id}`);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Unable to import document");
      setImporting(false);
      creationInFlight.current = false;
    }
  }

  function openRename(document: DocumentListItem) {
    setRenameDocument(document);
    setRenameTitle(document.title);
    setOpenMenu(null);
  }

  async function saveRename() {
    if (!renameDocument || !renameTitle.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${renameDocument.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: renameTitle.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to rename document");
      setDocuments((current) =>
        current.map((document) =>
          document.id === renameDocument.id
            ? { ...document, title: body.data.document.title, updated_at: body.data.document.updated_at }
            : document,
        ),
      );
      setSuccess("Document renamed");
      setRenameDocument(null);
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : "Unable to rename document");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteDocument) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${deleteDocument.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to delete document");
      setDocuments((current) => current.filter((document) => document.id !== deleteDocument.id));
      setSuccess("Document deleted");
      setDeleteDocument(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete document");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!success) return;
    const timeout = window.setTimeout(() => setSuccess(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [success]);

  const sortedDocuments = [...documents].sort((a, b) =>
    sort === "title"
      ? a.title.localeCompare(b.title)
      : new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Workspace</p>
          <h1 className="mt-1 text-[22px] font-semibold tracking-tight">
            {filter === "owned" ? "My documents" : filter === "shared" ? "Shared with me" : "All documents"}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Find, organize, and open your work.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={importInput}
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            className="sr-only"
            aria-label="Choose a text or Markdown document to import"
            onChange={(event) => void importDocument(event)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => importInput.current?.click()}
            disabled={creating || importing}
          >
            <Upload />
            {importing ? "Importing..." : "Import document"}
          </Button>
          <Button type="button" onClick={createDocument} disabled={creating || importing}>
            <Plus />
            {creating ? "Creating..." : "New document"}
          </Button>
        </div>
      </div>

      {selectedFileName && (
        <p className="text-muted-foreground mt-3 truncate text-right text-xs" title={selectedFileName}>
          {importing ? "Importing: " : "Selected: "}
          {selectedFileName}
        </p>
      )}
      {success && (
        <div
          role="status"
          className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search documents"
            aria-label="Search documents"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="bg-surface flex rounded-md border p-1" aria-label="Document filters">
            {(
              [
                ["all", "All"],
                ["owned", "My documents"],
                ["shared", "Shared"],
              ] as [Filter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => changeFilter(value)}
                aria-pressed={filter === value}
                className={`rounded px-3 py-1.5 text-sm ${
                  filter === value ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative hidden sm:block">
            <ArrowDownUp className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              aria-label="Sort documents"
              className="border-input bg-surface focus-visible:outline-ring h-9 rounded-md border pr-8 pl-8 text-xs font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <option value="updated">Last modified</option>
              <option value="title">Title</option>
            </select>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="bg-surface mt-6 overflow-hidden rounded-lg border" aria-label="Loading documents">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex h-16 items-center gap-3 border-b px-4 last:border-b-0">
              <div className="bg-muted size-8 animate-pulse rounded-md" />
              <div className="flex-1">
                <div className="bg-muted h-3 w-40 animate-pulse rounded" />
                <div className="bg-muted mt-2 h-2 w-24 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : documents.length === 0 ? (
        <section className="mt-6 rounded-lg border border-dashed px-6 py-16 text-center">
          <span className="bg-accent text-accent-foreground mx-auto flex size-10 items-center justify-center rounded-full">
            {filter === "shared" ? <Users className="size-5" /> : <FolderOpen className="size-5" />}
          </span>
          <h2 className="mt-4 font-medium">{search ? "No matching documents" : "No documents here"}</h2>
          <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
            {search ? "Try a different title or clear your search." : "Create a document to get started."}
          </p>
          {!search && (
            <Button type="button" variant="outline" className="mt-5" onClick={createDocument} disabled={creating}>
              <Plus />
              New document
            </Button>
          )}
        </section>
      ) : (
        <div className="bg-surface mt-6 overflow-hidden rounded-lg border">
          <div className="text-muted-foreground hidden h-10 items-center border-b px-4 text-[11px] font-medium tracking-wide uppercase sm:grid sm:grid-cols-[minmax(0,1fr)_90px_180px_132px]">
            <span>Name</span>
            <span>Access</span>
            <span>Owner</span>
            <span className="text-right">Modified</span>
          </div>
          {sortedDocuments.map((document) => (
            <article key={document.id} className="group hover:bg-muted/60 relative border-b last:border-b-0">
              <div className="flex h-[68px] items-center gap-3 px-3 pr-12 sm:grid sm:grid-cols-[minmax(0,1fr)_90px_180px_132px] sm:px-4 sm:pr-12">
                <Link
                  href={`/documents/${document.id}`}
                  className="focus-visible:outline-ring flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-2"
                >
                  <span className="bg-surface-secondary text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md border">
                    <FileText className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <h2 className="truncate text-sm font-medium">{document.title}</h2>
                    <span className="text-muted-foreground mt-0.5 block text-xs sm:hidden">
                      {document.permission === "owner"
                        ? "Owner"
                        : `${document.owner?.full_name ?? document.owner?.email ?? "Shared document"} · ${
                            document.permission === "editor" ? "Editor" : "Viewer"
                          }`}
                    </span>
                  </span>
                </Link>
                <span className="text-muted-foreground hidden text-xs sm:block">
                  {document.permission === "owner" ? "Owner" : document.permission === "editor" ? "Editor" : "Viewer"}
                </span>
                <span className="text-muted-foreground hidden truncate text-xs sm:block">
                  {document.ownership_category === "owned"
                    ? "You"
                    : (document.owner?.full_name ?? document.owner?.email ?? "Unknown owner")}
                </span>
                <span className="text-muted-foreground hidden text-right text-xs sm:block">
                  {formatModified(document.updated_at)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-3.5 right-3 shrink-0"
                  onClick={() => setOpenMenu(openMenu === document.id ? null : document.id)}
                  aria-label={`Actions for ${document.title}`}
                  aria-expanded={openMenu === document.id}
                >
                  <MoreHorizontal />
                </Button>
              </div>

              {openMenu === document.id && (
                <div className="bg-surface absolute top-14 right-4 z-10 w-40 rounded-md border p-1 shadow-lg">
                  <Link
                    href={`/documents/${document.id}`}
                    className="hover:bg-muted flex h-9 items-center gap-2 rounded px-3 text-sm"
                    onClick={() => setOpenMenu(null)}
                  >
                    <FileText />
                    Open
                  </Link>
                  {document.permission !== "viewer" && (
                    <button
                      type="button"
                      className="hover:bg-muted flex h-9 w-full items-center gap-2 rounded px-3 text-sm"
                      onClick={() => openRename(document)}
                    >
                      <Pencil />
                      Rename
                    </button>
                  )}
                  {document.permission === "owner" && (
                    <button
                      type="button"
                      className="hover:bg-muted flex h-9 w-full items-center gap-2 rounded px-3 text-sm text-red-600"
                      onClick={() => {
                        setDeleteDocument(document);
                        setOpenMenu(null);
                      }}
                    >
                      <Trash2 />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {renameDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-title"
            className="bg-surface w-full max-w-md rounded-lg border p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="rename-title" className="font-semibold">
                Rename document
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setRenameDocument(null)}
                aria-label="Close"
              >
                <X />
              </Button>
            </div>
            <Input
              autoFocus
              value={renameTitle}
              onChange={(event) => setRenameTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void saveRename();
              }}
              className="mt-4"
            />
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRenameDocument(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={saveRename} disabled={saving || !renameTitle.trim()}>
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {deleteDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="bg-surface w-full max-w-md rounded-lg border p-5 shadow-xl"
          >
            <h2 id="delete-title" className="font-semibold">
              Delete “{deleteDocument.title}”?
            </h2>
            <p className="text-muted-foreground mt-2 text-sm">This action cannot be undone.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteDocument(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={confirmDelete} disabled={saving}>
                {saving ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
