import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentWorkspace } from "@/components/editor/document-workspace";
import { documentIdSchema } from "@/lib/validations/documents";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const { id } = await params;
  if (!documentIdSchema.safeParse(id).success) notFound();
  return <DocumentWorkspace key={id} documentId={id} />;
}
