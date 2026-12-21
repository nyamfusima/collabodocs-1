import Image from "next/image";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center", className)}>
      <Image
        src="/collabdocs-logo.png"
        alt="CollabDocs"
        width={1392}
        height={304}
        priority
        className="h-7 w-auto max-w-full object-contain"
      />
    </span>
  );
}
