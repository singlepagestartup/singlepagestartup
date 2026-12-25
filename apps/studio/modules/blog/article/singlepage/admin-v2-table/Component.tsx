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

const article = fixture.records[0];
const placementRows = [
  {
    id: "009d6269-eed0-40bd-99b5-fb2e77274d73",
    adminTitle: "Блок с примерами",
    slug: "content-protected-rich",
    updatedAt: article.updatedAt,
    details: (
      <p className="mt-4 text-sm">
        Виджет снят со статьи «{article.adminTitle}». Он остаётся в других
        статьях.
      </p>
    ),
  },
];

export function Component({
  variant = "admin-v2-table",
  placements = false,
  ...controls
}: IComponentProps) {
  return (
    <section
      className="mx-auto min-w-0 max-w-6xl px-3 py-6 sm:px-6"
      data-module="blog"
      data-model="article"
      data-variant={variant}
      data-id={placements ? article.id : undefined}
    >
      <p className="mb-2 text-xs text-muted-foreground">
        {fixture.schema.module} / {fixture.schema.entity}
        {placements && <> / {article.adminTitle}</>}
      </p>
      <RecordTable
        key={JSON.stringify([placements, controls])}
        module="blog"
        model="article"
        records={placements ? placementRows : rows}
        relation={
          placements ? "articles-to-website-builder-module-widgets" : undefined
        }
        title={placements ? "Размещения в статье" : "Статьи"}
        {...controls}
      />
    </section>
  );
}
