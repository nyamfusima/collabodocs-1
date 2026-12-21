"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownUp,
  FileText,
  Folder as FolderIcon,
  FolderInput,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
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
import { DOCUMENT_TEMPLATES } from "@/lib/templates";
import type { DocumentListItem, Folder, SearchResult, TemplateId } from "@/types";

type Filter = "all" | "owned" | "shared";
type Sort = "updated" | "title";
type FolderDialog = { mode: "create" } | { mode: "rename"; folder: Folder } | { mode: "delete"; folder: Folder };

const ROLE_LABELS = { owner: "Owner", editor: "Editor", commenter: "Commenter", viewer: "Viewer" } as const;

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
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [folderDialog, setFolderDialog] = useState<FolderDialog | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);
  const [moveDocument, setMoveDocument] = useState<DocumentListItem | null>(null);
  const [moveTarget, setMoveTarget] = useState("");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadFolders() {
      try {
        const response = await fetch("/api/folders", { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load folders");
        setFolders(body.data.folders);
        setFolderError(null);
      } catch (folderError) {
        if (!controller.signal.aborted) {
          setFolderError(folderError instanceof Error ? folderError.message : "Unable to load folders");
        }
      }
    }
    void loadFolders();
    return () => controller.abort();
  }, []);

  // Debounced global search over titles and content, limited by Row Level Security on the server.
  useEffect(() => {
    const query = search.trim();
    if (!query) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}&filter=${filter}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to search documents");
        setSearchResults(body.data.results);
        setError(null);
      } catch (searchError) {
        if (controller.signal.aborted) return;
        setSearchResults([]);
        setError(searchError instanceof Error ? searchError.message : "Unable to search documents");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [filter, search]);

  useEffect(() => {
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/documents?${new URLSearchParams({ filter }).toString()}`, {
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load documents");
        setDocuments(body.data.documents);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load documents");
      } finally {
        setLoading(false);
      }
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [filter]);

  function changeFilter(nextFilter: Filter) {
    const params = nextFilter === "all" ? "" : `?filter=${nextFilter}`;
    router.replace(`/dashboard${params}`);
  }

  async function createDocument(template: TemplateId = "blank") {
    if (creationInFlight.current) return;
    creationInFlight.current = true;
    setCreating(true);
    setError(null);

    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template,
          title: DOCUMENT_TEMPLATES.find((item) => item.id === template)?.title,
          ...(activeFolder ? { folderId: activeFolder } : {}),
        }),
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

  async function submitFolderDialog() {
    if (!folderDialog || folderBusy) return;
    setFolderBusy(true);
    setError(null);
    try {
      if (folderDialog.mode === "create" || folderDialog.mode === "rename") {
        const isCreate = folderDialog.mode === "create";
        const response = await fetch(isCreate ? "/api/folders" : `/api/folders/${folderDialog.folder.id}`, {
          method: isCreate ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: folderName }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to save folder");
        const saved: Folder = body.data.folder;
        setFolders((current) =>
          (isCreate ? [...current, saved] : current.map((item) => (item.id === saved.id ? saved : item))).sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        setSuccess(isCreate ? "Folder created." : "Folder renamed.");
      } else {
        const response = await fetch(`/api/folders/${folderDialog.folder.id}`, { method: "DELETE" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to delete folder");
        const deletedId = folderDialog.folder.id;
        setFolders((current) => current.filter((item) => item.id !== deletedId));
        setDocuments((current) =>
          current.map((item) => (item.folder_id === deletedId ? { ...item, folder_id: null } : item)),
        );
        setActiveFolder((current) => (current === deletedId ? null : current));
        setSuccess("Folder deleted. Its documents were moved to the root.");
      }
      setFolderDialog(null);
    } catch (folderError) {
      setError(folderError instanceof Error ? folderError.message : "Unable to update folder");
    } finally {
      setFolderBusy(false);
    }
  }

  async function submitMove() {
    if (!moveDocument || folderBusy) return;
    setFolderBusy(true);
    setError(null);
    try {
      const folderId = moveTarget || null;
      const response = await fetch(`/api/documents/${moveDocument.id}/folder`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to move document");
      setDocuments((current) =>
        current.map((item) => (item.id === moveDocument.id ? { ...item, folder_id: folderId } : item)),
      );
      setSuccess("Document moved.");
      setMoveDocument(null);
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : "Unable to move document");
    } finally {
      setFolderBusy(false);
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

  const visibleDocuments = activeFolder ? documents.filter((item) => item.folder_id === activeFolder) : documents;
  const filteredSearchResults = (searchResults ?? []).filter(
    (item) => filter === "all" || (filter === "owned" ? item.owned : !item.owned),
  );
  const sortedDocuments = [...visibleDocuments].sort((a, b) =>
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
          <Button type="button" onClick={() => setTemplatePickerOpen(true)} disabled={creating || importing}>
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
            onChange={(event) => {
              setSearchResults(null);
              setSearch(event.target.value);
            }}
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

      {!search.trim() && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Folders">
          <button
            type="button"
            onClick={() => setActiveFolder(null)}
            aria-pressed={activeFolder === null}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${
              activeFolder === null ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FolderOpen className="size-3.5" />
            All folders
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => setActiveFolder(folder.id)}
              aria-pressed={activeFolder === folder.id}
              className={`inline-flex h-8 max-w-48 items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${
                activeFolder === folder.id
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FolderIcon className="size-3.5 shrink-0" />
              <span className="truncate">{folder.name}</span>
            </button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setFolderName("");
              setFolderDialog({ mode: "create" });
            }}
          >
            <FolderPlus />
            New folder
          </Button>
          {activeFolder && folders.find((folder) => folder.id === activeFolder) && (
            <span className="ml-auto flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const folder = folders.find((item) => item.id === activeFolder);
                  if (!folder) return;
                  setFolderName(folder.name);
                  setFolderDialog({ mode: "rename", folder });
                }}
              >
                <Pencil />
                Rename folder
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-600"
                onClick={() => {
                  const folder = folders.find((item) => item.id === activeFolder);
                  if (folder) setFolderDialog({ mode: "delete", folder });
                }}
              >
                <Trash2 />
                Delete folder
              </Button>
            </span>
          )}
        </div>
      )}
      {folderError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {folderError}
        </p>
      )}

      {search.trim() ? (
        <section className="bg-surface mt-6 overflow-hidden rounded-lg border" aria-label="Search results">
          {searchResults === null ? (
            <p role="status" className="text-muted-foreground flex items-center gap-2 px-4 py-8 text-sm">
              <LoaderCircle className="size-4 animate-spin" />
              Searching...
            </p>
          ) : filteredSearchResults.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <h2 className="font-medium">No matching documents</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Try a different word. Titles and content of documents you can access are searched.
              </p>
            </div>
          ) : (
            <ul aria-busy={searching}>
              {filteredSearchResults.map((result) => (
                <li key={result.id} className="border-b last:border-b-0">
                  <Link
                    href={`/documents/${result.id}`}
                    className="hover:bg-muted/60 focus-visible:outline-ring block px-4 py-3 focus-visible:outline-2"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">{result.title}</span>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        {result.owned ? "Owned" : "Shared"} · {formatModified(result.updated_at)}
                      </span>
                    </span>
                    {result.snippet && (
                      <span className="text-muted-foreground mt-1 block truncate text-xs">{result.snippet}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : loading ? (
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
      ) : sortedDocuments.length === 0 ? (
        <section className="mt-6 rounded-lg border border-dashed px-6 py-16 text-center">
          <span className="bg-accent text-accent-foreground mx-auto flex size-10 items-center justify-center rounded-full">
            {filter === "shared" ? <Users className="size-5" /> : <FolderOpen className="size-5" />}
          </span>
          <h2 className="mt-4 font-medium">{activeFolder ? "No documents in this folder" : "No documents here"}</h2>
          <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
            {activeFolder ? "Move an owned document here or create a new one." : "Create a document to get started."}
          </p>
          {!search && (
            <Button
              type="button"
              variant="outline"
              className="mt-5"
              onClick={() => setTemplatePickerOpen(true)}
              disabled={creating}
            >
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
                            ROLE_LABELS[document.permission]
                          }`}
                    </span>
                  </span>
                </Link>
                <span className="text-muted-foreground hidden text-xs sm:block">
                  {ROLE_LABELS[document.permission]}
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
                <div className="bg-surface absolute top-14 right-4 z-10 w-44 rounded-md border p-1 shadow-lg">
                  <Link
                    href={`/documents/${document.id}`}
                    className="hover:bg-muted flex h-9 items-center gap-2 rounded px-3 text-sm"
                    onClick={() => setOpenMenu(null)}
                  >
                    <FileText />
                    Open
                  </Link>
                  {(document.permission === "owner" || document.permission === "editor") && (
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
                      className="hover:bg-muted flex h-9 w-full items-center gap-2 rounded px-3 text-sm"
                      onClick={() => {
                        setMoveDocument(document);
                        setMoveTarget(document.folder_id ?? "");
                        setOpenMenu(null);
                      }}
                    >
                      <FolderInput />
                      Move to folder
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

      {templatePickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="template-title"
            className="bg-surface w-full max-w-xl rounded-lg border p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="template-title" className="font-semibold">
                Choose a template
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setTemplatePickerOpen(false)}
                aria-label="Close"
              >
                <X />
              </Button>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {DOCUMENT_TEMPLATES.map((template) => (
                <li key={template.id}>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => void createDocument(template.id)}
                    className="hover:bg-muted/60 focus-visible:outline-ring h-full w-full rounded-md border p-3 text-left focus-visible:outline-2 disabled:opacity-60"
                  >
                    <span className="block text-sm font-medium">{template.name}</span>
                    <span className="text-muted-foreground mt-1 block text-xs">{template.description}</span>
                  </button>
                </li>
              ))}
            </ul>
            {creating && (
              <p role="status" className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
                <LoaderCircle className="size-3.5 animate-spin" />
                Creating document...
              </p>
            )}
          </div>
        </div>
      )}

      {folderDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-dialog-title"
            className="bg-surface w-full max-w-md rounded-lg border p-5 shadow-xl"
          >
            <h2 id="folder-dialog-title" className="font-semibold">
              {folderDialog.mode === "create"
                ? "New folder"
                : folderDialog.mode === "rename"
                  ? "Rename folder"
                  : "Delete folder?"}
            </h2>
            {folderDialog.mode === "delete" ? (
              <p className="text-muted-foreground mt-3 text-sm">
                &quot;{folderDialog.folder.name}&quot; will be deleted. Its documents are kept and moved to the root.
              </p>
            ) : (
              <Input
                autoFocus
                value={folderName}
                maxLength={80}
                aria-label="Folder name"
                onChange={(event) => setFolderName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void submitFolderDialog();
                }}
                className="mt-4"
              />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setFolderDialog(null)} disabled={folderBusy}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void submitFolderDialog()}
                disabled={folderBusy || (folderDialog.mode !== "delete" && !folderName.trim())}
              >
                {folderBusy && <LoaderCircle className="animate-spin" />}
                {folderDialog.mode === "delete" ? "Delete folder" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {moveDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-title"
            className="bg-surface w-full max-w-md rounded-lg border p-5 shadow-xl"
          >
            <h2 id="move-title" className="font-semibold">
              Move &quot;{moveDocument.title}&quot;
            </h2>
            <select
              value={moveTarget}
              onChange={(event) => setMoveTarget(event.target.value)}
              aria-label="Destination folder"
              className="border-input bg-surface focus-visible:outline-ring mt-4 h-9 w-full rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <option value="">No folder (root)</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setMoveDocument(null)} disabled={folderBusy}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void submitMove()} disabled={folderBusy}>
                {folderBusy && <LoaderCircle className="animate-spin" />}
                Move
              </Button>
            </div>
          </div>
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
