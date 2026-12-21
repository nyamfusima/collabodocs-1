import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { documentIdSchema } from "@/lib/validations/documents";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const { id } = await params;
  if (!documentIdSchema.safeParse(id).success) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Untitled document</h1>
      <p className="text-muted-foreground mt-1 font-mono text-xs">{id}</p>

      <div className="bg-surface mt-6 min-h-96 rounded-lg border p-8">
        <p className="text-muted-foreground text-sm">The rich-text editor will be mounted here in a later phase.</p>
      </div>
    </div>
  );
}
