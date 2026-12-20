"use client";

import { variant } from "./interface";
import {
  FormRelations,
  type IRelationSection,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";

export function ProviderDetails({
  id,
  language,
  relationSections,
}: {
  id: string;
  language: string;
  relationSections?: readonly IRelationSection[];
}) {
  return (
    <div
      data-module="rbac"
      data-model="identity"
      data-id={id}
      data-variant={variant}
      className="min-h-full bg-slate-50"
    >
      <header className="border-b border-border bg-white px-6 pb-4 pt-6">
        <h2 className="text-3xl font-bold tracking-tight">Identity</h2>
        <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
          {id}
        </p>
      </header>
      <div className="px-6 py-6">
        <FormRelations
          module="rbac"
          name="identity"
          id={id}
          language={language}
          sections={relationSections}
        >
          <p>Outbound provider identity</p>
        </FormRelations>
      </div>
    </div>
  );
}
