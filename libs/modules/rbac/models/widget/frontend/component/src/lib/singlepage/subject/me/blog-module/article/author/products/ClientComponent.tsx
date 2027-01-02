"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { IComponentProps } from "./interface";

// Persisted publication workspace links now open the regular store catalogue.
export function ClientComponent({
  language,
}: Pick<IComponentProps, "language">) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/${encodeURIComponent(language)}/crm/workspace`);
  }, [router, language]);
  return null;
}
