"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, MessageSquare, Reply, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DocumentComment } from "@/types";

function formatCommentDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function DocumentCommentsDialog({
  documentId,
  canComment,
  isOwner,
  onClose,
}: {
  documentId: string;
  canComment: boolean;
  isOwner: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyComment, setBusyComment] = useState<string | null>(null);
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
    async function loadComments() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/documents/${documentId}/comments`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Unable to load comments");
        setComments(result.data.comments);
        setUserId(result.data.user_id ?? null);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load comments");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadComments();
    return () => controller.abort();
  }, [documentId]);

  const threads = useMemo(() => {
    const replies = new Map<string, DocumentComment[]>();
    for (const comment of comments) {
      if (comment.parent_id) replies.set(comment.parent_id, [...(replies.get(comment.parent_id) ?? []), comment]);
    }
    return comments
      .filter((comment) => !comment.parent_id)
      .map((comment) => ({ comment, replies: replies.get(comment.id) ?? [] }));
  }, [comments]);

  async function postComment(text: string, parentId?: string) {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, ...(parentId ? { parentId } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to add comment");
      setComments((current) => [...current, result.data.comment]);
      return true;
    } catch (commentError) {
      setError(commentError instanceof Error ? commentError.message : "Unable to add comment");
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || submitting) return;
    if (await postComment(body)) setBody("");
  }

  async function addReply(event: FormEvent<HTMLFormElement>, parentId: string) {
    event.preventDefault();
    if (!replyBody.trim() || submitting) return;
    if (await postComment(replyBody, parentId)) {
      setReplyBody("");
      setReplyTo(null);
    }
  }

  async function setResolved(comment: DocumentComment, resolved: boolean) {
    setBusyComment(comment.id);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/comments/${comment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to update comment");
      setComments((current) => current.map((item) => (item.id === comment.id ? result.data.comment : item)));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update comment");
    } finally {
      setBusyComment(null);
    }
  }

  async function deleteComment(comment: DocumentComment) {
    setBusyComment(comment.id);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${documentId}/comments/${comment.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to delete comment");
      setComments((current) => current.filter((item) => item.id !== comment.id && item.parent_id !== comment.id));
      setConfirmDelete(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete comment");
    } finally {
      setBusyComment(null);
    }
  }

  function renderComment(comment: DocumentComment, isReply: boolean) {
    const canDelete = comment.author_id === userId || isOwner;
    return (
      <div className={isReply ? "border-l-2 pl-3" : undefined}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{comment.author_name}</p>
            <time className="text-muted-foreground text-xs" dateTime={comment.created_at}>
              {formatCommentDate(comment.created_at)}
            </time>
          </div>
          {!isReply && comment.resolved_at && (
            <span className="text-success inline-flex items-center gap-1 text-xs">
              <Check className="size-3.5" />
              Resolved
            </span>
          )}
        </div>
        <p className="mt-2 text-sm break-words whitespace-pre-wrap">{comment.body}</p>
        <div className="mt-2 flex flex-wrap justify-end gap-1">
          {!isReply && canComment && (
            <>
              <Button type="button" variant="ghost" size="sm" onClick={() => setReplyTo(comment.id)}>
                <Reply />
                Reply
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busyComment !== null}
                onClick={() => void setResolved(comment, !comment.resolved_at)}
              >
                {busyComment === comment.id ? (
                  <LoaderCircle className="animate-spin" />
                ) : comment.resolved_at ? (
                  <RotateCcw />
                ) : (
                  <Check />
                )}
                {comment.resolved_at ? "Reopen" : "Resolve"}
              </Button>
            </>
          )}
          {canDelete &&
            (confirmDelete === comment.id ? (
              <span className="flex items-center gap-1" role="group" aria-label="Confirm deletion">
                <span className="text-xs text-red-700">{isReply ? "Delete this reply?" : "Delete this thread?"}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyComment !== null}
                  onClick={() => void deleteComment(comment)}
                >
                  {busyComment === comment.id && <LoaderCircle className="animate-spin" />}
                  Delete
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
                  Cancel
                </Button>
              </span>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(comment.id)}
                aria-label={`Delete comment by ${comment.author_name}`}
              >
                <Trash2 />
              </Button>
            ))}
        </div>
      </div>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="document-comments-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="bg-surface text-foreground m-auto max-h-[88vh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-xl border p-0 shadow-xl backdrop:bg-black/40"
    >
      <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="text-muted-foreground size-4" />
          <h2 id="document-comments-title" className="font-semibold">
            Document comments
          </h2>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close comments">
          <X />
        </Button>
      </header>

      <div className="space-y-4 p-4 sm:p-6">
        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
            <LoaderCircle className="size-4 animate-spin" />
            Loading comments...
          </p>
        ) : threads.length === 0 ? (
          <p className="text-muted-foreground py-5 text-center text-sm">No comments yet.</p>
        ) : (
          <ol className="space-y-3">
            {threads.map(({ comment, replies }) => (
              <li
                key={comment.id}
                className={`space-y-3 rounded-md border p-3 ${comment.resolved_at ? "bg-muted/50 opacity-80" : "bg-surface"}`}
              >
                {renderComment(comment, false)}
                {replies.map((reply) => (
                  <div key={reply.id}>{renderComment(reply, true)}</div>
                ))}
                {replyTo === comment.id && canComment && (
                  <form onSubmit={(event) => void addReply(event, comment.id)} className="space-y-2">
                    <label htmlFor={`reply-${comment.id}`} className="sr-only">
                      Reply to {comment.author_name}
                    </label>
                    <textarea
                      id={`reply-${comment.id}`}
                      value={replyBody}
                      onChange={(event) => setReplyBody(event.target.value)}
                      maxLength={4000}
                      rows={2}
                      autoFocus
                      disabled={submitting}
                      className="border-input bg-surface focus-visible:outline-ring w-full resize-y rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1"
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setReplyTo(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={submitting || !replyBody.trim()}>
                        {submitting && <LoaderCircle className="animate-spin" />}
                        Reply
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ol>
        )}

        {canComment ? (
          <form onSubmit={addComment} className="space-y-2 border-t pt-4">
            <label htmlFor="new-document-comment" className="text-sm font-medium">
              Add a comment
            </label>
            <textarea
              id="new-document-comment"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={4000}
              rows={3}
              disabled={submitting}
              required
              className="border-input bg-surface focus-visible:outline-ring w-full resize-y rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground text-xs">{body.length}/4000</span>
              <Button type="submit" disabled={submitting || !body.trim()}>
                {submitting && <LoaderCircle className="animate-spin" />}
                {submitting ? "Adding..." : "Comment"}
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-muted-foreground border-t pt-4 text-xs">
            Viewers can read comments but cannot add or resolve them.
          </p>
        )}
      </div>
    </dialog>
  );
}
