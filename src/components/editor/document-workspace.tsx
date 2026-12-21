"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DocumentDetail } from "@/types";

export function DocumentWorkspace({ documentId }: { documentId: string }) {
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialTitle = useRef("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/documents/${documentId}`, { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Unable to load document");
        if (!active) return;
        setDocument(body.data.document);
        setTitle(body.data.document.title);
        initialTitle.current = body.data.document.title;
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load document");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [documentId]);

  async function saveTitle() {
    if (!document || title.trim() === initialTitle.current || !title.trim()) return;
    setSaving(true);
    setError(null);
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
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save title");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl animate-pulse" aria-label="Loading document">
        <div className="bg-muted h-9 w-64 rounded" />
        <div className="bg-muted mt-8 h-[560px] rounded-lg border" />
      </div>
    );
  }

  if (error && !document) {
    return (
      <div className="mx-auto w-full max-w-xl py-12 text-center">
        <h1 className="text-xl font-semibold">Document unavailable</h1>
        <p role="alert" className="text-muted-foreground mt-2 text-sm">
          {error}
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

  const canRename = document.permission === "owner" || document.permission === "editor";

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="text-muted-foreground hover:text-foreground focus-visible:outline-ring flex h-9 items-center gap-2 rounded-md text-sm focus-visible:outline-2"
        >
          <ArrowLeft className="size-4" />
          Dashboard
        </Link>
        <Button
          type="button"
          variant="outline"
          disabled
          aria-label="Document sharing will be available in a later milestone"
        >
          <Share2 />
          Share
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        {canRename ? (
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
            className="focus-visible:border-input h-auto border-transparent bg-transparent px-0 text-2xl font-semibold shadow-none focus-visible:px-3"
          />
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        )}
        <p className="text-muted-foreground min-w-28 text-right text-xs">
          {saving
            ? "Saving..."
            : saved
              ? "Saved"
              : "Last saved " +
                new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
                  new Date(document.updated_at),
                )}
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="bg-surface mt-6 min-h-[560px] rounded-lg border shadow-sm" aria-label="Document editor">
        <div className="border-b px-6 py-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">
              {document.permission === "owner" ? "Owner" : document.permission === "editor" ? "Editor" : "Viewer"}
            </span>
            {saved && (
              <span className="flex items-center gap-1 text-emerald-700">
                <Check className="size-3" />
                Saved
              </span>
            )}
          </div>
        </div>
        <div className="px-8 py-10 sm:px-12">
          <p className="text-muted-foreground text-sm">
            The rich-text editor will be added in the next milestone. This document title and workspace are ready for
            editing.
          </p>
        </div>
      </section>
    </div>
  );
}
