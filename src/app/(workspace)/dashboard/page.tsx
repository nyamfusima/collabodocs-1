import type { Metadata } from "next";
import { FilePlus2 } from "lucide-react";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Your documents and documents shared with you will appear here.
        </p>
      </div>

      <section
        aria-labelledby="documents-heading"
        className="bg-surface rounded-lg border border-dashed px-6 py-16 text-center"
      >
        <span className="bg-accent text-accent-foreground mx-auto flex size-10 items-center justify-center rounded-full">
          <FilePlus2 className="size-5" aria-hidden="true" />
        </span>
        <h2 id="documents-heading" className="mt-4 text-base font-medium">
          No documents yet
        </h2>
        <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
          Document creation, import and sharing are coming in the next phases.
        </p>
      </section>
    </div>
  );
}
