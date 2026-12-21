"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FileText, FolderOpen, MoreHorizontal, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DocumentListItem } from "@/types";

type Filter = "all" | "owned" | "shared";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function DocumentDashboard({ initialFilter }: { initialFilter: Filter }) {
  const router = useRouter();
  // The URL (?filter=) is the source of truth so sidebar links and the filter tabs stay in sync.
  const filter = initialFilter;
  const [search, setSearch] = useState("");
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [renameDocument, setRenameDocument] = useState<DocumentListItem | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [deleteDocument, setDeleteDocument] = useState<DocumentListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const creationInFlight = useRef(false);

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

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-sm">Workspace</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Welcome to CollabDocs</h1>
          <p className="text-muted-foreground mt-1 text-sm">Find or create a document to continue.</p>
        </div>
        <Button type="button" onClick={createDocument} disabled={creating}>
          <Plus />
          {creating ? "Creating..." : "New document"}
        </Button>
      </div>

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
      </div>

      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading documents">
          {[0, 1, 2].map((item) => (
            <div key={item} className="bg-muted h-36 animate-pulse rounded-lg border" />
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
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {documents.map((document) => (
            <article key={document.id} className="bg-surface relative rounded-lg border p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/documents/${document.id}`}
                  className="focus-visible:outline-ring flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-2"
                >
                  <span className="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
                    <FileText className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <h2 className="truncate font-medium">{document.title}</h2>
                    <span className="text-muted-foreground text-xs">
                      {document.permission === "owner"
                        ? "Owned by you"
                        : `Shared · ${document.permission === "editor" ? "Can edit" : "Can view"}`}
                    </span>
                  </span>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setOpenMenu(openMenu === document.id ? null : document.id)}
                  aria-label={`Actions for ${document.title}`}
                  aria-expanded={openMenu === document.id}
                >
                  <MoreHorizontal />
                </Button>
              </div>

              <p className="text-muted-foreground mt-5 text-xs">Modified {formatDate(document.updated_at)}</p>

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
