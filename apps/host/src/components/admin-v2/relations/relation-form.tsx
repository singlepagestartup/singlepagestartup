"use client";

import type { ReactNode } from "react";
import type { IRelationControls, IRelationEditorProps } from "./interface";

export async function relationForm<P extends object>(
  load: () => Promise<{ Component: (props: P) => ReactNode }>,
  loadDelete: () => Promise<IRelationControls["useDelete"]>,
  protectedVariants: readonly string[] = [],
): Promise<IRelationControls> {
  const [{ Component }, useDelete] = await Promise.all([load(), loadDelete()]);
  return {
    Editor: function RelationForm({
      scope,
      data,
      initialValues,
    }: IRelationEditorProps) {
      // Edit uses the form's by-ID reader. Create passes the scoped defaults.
      const props = {
        variant: "admin-v2-form",
        isServer: false,
        language: scope.language,
        data: data ?? initialValues,
      };
      return <Component {...(props as unknown as P)} />;
    },
    canEdit: (row) => !protectedVariants.includes(Reflect.get(row, "variant")),
    useDelete,
  };
}
