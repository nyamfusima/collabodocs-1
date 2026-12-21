import type { Metadata } from "next";
import { DocumentDashboard } from "@/components/dashboard/document-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const params = await searchParams;
  const filter = params.filter === "owned" || params.filter === "shared" ? params.filter : "all";
  return <DocumentDashboard initialFilter={filter} />;
}
