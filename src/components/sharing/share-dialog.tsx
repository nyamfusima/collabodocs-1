"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, MailPlus, Shield, Trash2, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createShareSchema } from "@/lib/validations/shares";
import type { CollaboratorProfile, DocumentCollaborator, SharePermission } from "@/types";

type ShareDialogProps = {
  document: { id: string; title: string };
  onClose: () => void;
};

function displayName(profile: Pick<DocumentCollaborator, "email" | "full_name">) {
  return profile.full_name?.trim() || profile.email || "Unknown collaborator";
}

export function ShareDialog({ document, onClose }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [owner, setOwner] = useState<CollaboratorProfile | null>(null);
  const [collaborators, setCollaborators] = useState<DocumentCollaborator[]>([]);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<SharePermission>("viewer");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCollaborators() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/shares?documentId=${encodeURIComponent(document.id)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load collaborators");
        setOwner(body.data.owner);
        setCollaborators(body.data.collaborators);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load collaborators");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadCollaborators();
    return () => controller.abort();
  }, [document.id]);

  async function addCollaborator(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = createShareSchema.safeParse({ documentId: document.id, email, permission });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    if (owner?.email && input.data.email === owner.email.toLowerCase()) {
      setError("You already own this document and cannot share it with yourself");
      return;
    }
    if (collaborators.some((collaborator) => collaborator.email?.toLowerCase() === input.data.email)) {
      setError("This person already has access to the document");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to share document");
      setCollaborators((current) => [...current, body.data.collaborator]);
      setEmail("");
      setSuccess(`Shared with ${body.data.collaborator.email}`);
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Unable to share document");
    } finally {
      setSubmitting(false);
    }
  }

  async function changePermission(collaborator: DocumentCollaborator, nextPermission: SharePermission) {
    if (collaborator.permission === nextPermission) return;
    setActiveShareId(collaborator.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/shares/${collaborator.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permission: nextPermission }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to update access");
      setCollaborators((current) =>
        current.map((item) => (item.id === collaborator.id ? body.data.collaborator : item)),
      );
      setSuccess(`Access updated for ${collaborator.email ?? "collaborator"}`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update access");
    } finally {
      setActiveShareId(null);
    }
  }

  async function removeCollaborator(collaborator: DocumentCollaborator) {
    setActiveShareId(collaborator.id);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/shares/${collaborator.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to remove access");
      setCollaborators((current) => current.filter((item) => item.id !== collaborator.id));
      setSuccess(`Removed access for ${collaborator.email ?? "collaborator"}`);
      setConfirmRemoveId(null);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove access");
    } finally {
      setActiveShareId(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-dialog-title"
      aria-describedby="share-dialog-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="bg-surface text-foreground m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border p-0 shadow-xl backdrop:bg-black/30"
    >
      <div className="flex items-start justify-between border-b px-5 py-4">
        <div className="min-w-0">
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <Shield className="size-3.5" />
            You own this document
          </div>
          <h2 id="share-dialog-title" className="mt-1 truncate text-lg font-semibold">
            Share document
          </h2>
          <p id="share-dialog-description" className="text-muted-foreground mt-0.5 truncate text-sm">
            {document.title}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close sharing dialog">
          <X />
        </Button>
      </div>

      <div className="space-y-5 p-5">
        <form onSubmit={addCollaborator} className="space-y-3">
          <label htmlFor="share-email" className="text-sm font-medium">
            Add people
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Input
                id="share-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
                required
                autoFocus
              />
            </div>
            <select
              aria-label="New collaborator permission"
              value={permission}
              onChange={(event) => setPermission(event.target.value as SharePermission)}
              disabled={submitting}
              className="border-input bg-surface focus-visible:outline-ring h-9 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <option value="viewer">Viewer</option>
              <option value="commenter">Commenter</option>
              <option value="editor">Editor</option>
            </select>
            <Button type="submit" disabled={submitting || !email.trim()}>
              {submitting ? <LoaderCircle className="animate-spin" /> : <MailPlus />}
              Share
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            They must have a CollabDocs account. They are notified in the app; email delivery is not configured.
          </p>
        </form>

        {success && (
          <p
            role="status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            {success}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}

        <section aria-labelledby="collaborators-heading">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 id="collaborators-heading" className="text-sm font-semibold">
              People with access
            </h3>
            {!loading && <span className="text-muted-foreground text-xs">{collaborators.length + 1} people</span>}
          </div>

          <div className="divide-y">
            <div className="flex min-h-16 items-center gap-3 py-3">
              <span className="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-full">
                <UserRound className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{owner?.full_name || "You"} (you)</p>
                <p className="text-muted-foreground truncate text-xs">{owner?.email || "Document owner"}</p>
              </div>
              <span className="text-muted-foreground text-xs">Owner</span>
            </div>

            {loading ? (
              <div className="text-muted-foreground flex items-center gap-2 py-5 text-sm" role="status">
                <LoaderCircle className="size-4 animate-spin" />
                Loading collaborators...
              </div>
            ) : collaborators.length === 0 ? (
              <p className="text-muted-foreground py-5 text-sm">Only you have access right now.</p>
            ) : (
              collaborators.map((collaborator) => (
                <div key={collaborator.id} className="flex min-h-16 flex-wrap items-center gap-3 py-3">
                  <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-full">
                    <UserRound className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{displayName(collaborator)}</p>
                    {collaborator.full_name && collaborator.email && (
                      <p className="text-muted-foreground truncate text-xs">{collaborator.email}</p>
                    )}
                  </div>
                  {confirmRemoveId === collaborator.id ? (
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground mr-1 text-xs">Remove access?</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={activeShareId === collaborator.id}
                        onClick={() => void removeCollaborator(collaborator)}
                      >
                        {activeShareId === collaborator.id ? "Removing..." : "Remove"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRemoveId(null)}
                        aria-label="Cancel removal"
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <select
                        value={collaborator.permission}
                        onChange={(event) => void changePermission(collaborator, event.target.value as SharePermission)}
                        disabled={activeShareId !== null}
                        aria-label={`Permission for ${collaborator.email ?? "collaborator"}`}
                        className="border-input bg-surface focus-visible:outline-ring h-8 rounded-md border px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-1"
                      >
                        <option value="viewer">Viewer</option>
                        <option value="commenter">Commenter</option>
                        <option value="editor">Editor</option>
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-red-700"
                        aria-label={`Remove access for ${collaborator.email ?? "collaborator"}`}
                        disabled={activeShareId !== null}
                        onClick={() => setConfirmRemoveId(collaborator.id)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </dialog>
  );
}
