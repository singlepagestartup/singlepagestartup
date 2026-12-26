import { RecordTable } from "../../../../shared/record-table";
import { Component as Card } from "../admin-v2-card";
import type { IComponentProps } from "./interface";
import fixture from "./data.json";

const rows = fixture.records.map((record) => ({
  id: record.id,
  adminTitle: record.adminTitle,
  updatedAt: record.updatedAt,
  slug: record.slug,
  details: <Card data={record} />,
}));

export function Component({
  variant = "admin-v2-table",
  ...controls
}: IComponentProps) {
  return (
    <section
      className="mx-auto min-w-0 max-w-6xl px-3 py-6 sm:px-6"
      data-module="website-builder"
      data-model="widget"
      data-variant={variant}
    >
      <p className="mb-2 text-xs text-muted-foreground">
        {fixture.schema.module} / {fixture.schema.entity}
      </p>
      <RecordTable
        key={JSON.stringify([controls])}
        module="website-builder"
        model="widget"
        records={rows}
        title="Виджеты"
        {...controls}
      />
    </section>
  );
}
