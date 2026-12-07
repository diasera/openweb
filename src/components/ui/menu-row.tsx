import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

/**
 * Grup baris ala Pengaturan antarmuka modern (kartu dengan pemisah). Dipakai field grup
 * Buat Pin dan gerbang Auth admin.
 */
export function MenuGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("divide-y divide-foreground/10 overflow-hidden dark:divide-white/10", className)}>
      {children}
    </Card>
  );
}
