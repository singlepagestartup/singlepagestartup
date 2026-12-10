import type { ReactNode } from "react";
import { cn } from "@sps/shared-frontend-client-utils";

interface IFieldsProps {
  fields: readonly { label: string; value: ReactNode }[];
  truncate?: boolean;
}

export function RowFields({ fields, truncate = false }: IFieldsProps) {
  return (
    <dl className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      {fields.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd
            className={cn(
              "text-slate-900",
              truncate ? "truncate" : "break-words",
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
