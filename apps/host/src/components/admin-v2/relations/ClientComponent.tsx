"use client";

import {
  lazy,
  Suspense,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { workflowResources } from "@sps/crm/frontend/component/src/lib/admin/workflow/resources";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import {
  AdminRelationsContext,
  AdditionalRelations,
  type IRelationScope,
  type IRelationSection,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { relationCatalog } from "./catalog";
import { relationReaders } from "./readers";
import {
  displayName,
  entityKey,
  relationFilters,
  relationViews,
} from "./views";
import type {
  IRelationEntity,
  IRelationView,
  UseRelationRecords,
} from "./interface";

interface IPanelProps {
  scope: IRelationScope;
  view: IRelationView;
}
type LoadReader = () => Promise<UseRelationRecords>;

const detailRoutes = new Set([
  "billing/transaction",
  "billing/wallet",
  ...workflowResources.map((name) => "crm/" + name),
  "rbac/execution",
]);

const referencedRelations = new Set(
  relationCatalog.flatMap((source) =>
    source.fields.filter((field) => field.kind === "relation").map(entityKey),
  ),
);

function LinkedRelation({
  entity,
  id,
  language,
}: {
  entity: IRelationEntity;
  id: string;
  language: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary
        aria-label={`Relations for ${id}`}
        className="cursor-pointer break-all font-mono"
      >
        {id}
      </summary>
      {open && (
        <AdditionalRelations
          module={entity.module}
          name={entity.name}
          id={id}
          language={language}
        />
      )}
    </details>
  );
}

function identifier(entity: IRelationEntity, value: unknown, language: string) {
  if (typeof value !== "string" || !value) return "—";
  const route = entityKey(entity);
  if (
    entity.kind === "relation" &&
    referencedRelations.has(route) &&
    !detailRoutes.has(route)
  ) {
    return <LinkedRelation entity={entity} id={value} language={language} />;
  }
  return detailRoutes.has(route) ? (
    <Link
      className="break-all font-mono hover:underline"
      href={`/${language}${ADMIN_BASE_PATH}/${route}/${encodeURIComponent(value)}`}
    >
      {value}
    </Link>
  ) : (
    <span className="break-all font-mono">{value}</span>
  );
}

function Records({
  scope,
  view,
  useRecords,
}: IPanelProps & { useRecords: UseRelationRecords }) {
  const { source, field, outgoing } = view;
  const visibleFields = outgoing
    ? [field]
    : source.fields.filter((item) => item.column !== field.column);
  const columns: IReadOnlyTableColumn<{ id: string }>[] = [];
  if (!outgoing)
    columns.push({
      label: source.kind === "model" ? source.title : "Relation ID",
      cell: (row) => identifier(source, row.id, scope.language),
    });
  for (const column of new Set(visibleFields.map((item) => item.column))) {
    const candidates = visibleFields.filter((item) => item.column === column);
    columns.push({
      label: candidates.length === 1 ? candidates[0].label : "External widget",
      cell: (row) => {
        const target = candidates.find(
          (item) =>
            !item.discriminator ||
            Reflect.get(row, item.discriminator.column) ===
              item.discriminator.value,
        );
        if (!target) return "—";
        const value: unknown = Reflect.get(row, column);
        if (target.many && Array.isArray(value)) {
          return value.length ? (
            <ul>
              {value.map((id) => (
                <li key={id}>{identifier(target, id, scope.language)}</li>
              ))}
            </ul>
          ) : (
            "—"
          );
        }
        return identifier(target, value, scope.language);
      },
    });
  }

  if (source.roleColumn) {
    const role = source.roleColumn;
    columns.push({
      label: role === "role" ? "Role" : "Variant",
      cell: (row) => {
        const value: unknown = Reflect.get(row, role);
        return typeof value === "string" ? value : "—";
      },
    });
  }

  return (
    <ReadOnlyTable
      module={source.module}
      name={source.name}
      type={source.kind}
      language={scope.language}
      isServer={false}
      title={view.title}
      useRecords={useRecords}
      columns={columns}
      apiProps={{
        params: {
          filters: relationFilters(view, scope.id),
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      }}
    />
  );
}

function readerPanel(loader: LoadReader) {
  return lazy(async () => {
    const useRecords = await loader();
    return {
      default: function RelationRecords(props: IPanelProps) {
        return <Records {...props} useRecords={useRecords} />;
      },
    };
  });
}

const panels = new Map<string, LazyExoticComponent<ComponentType<IPanelProps>>>(
  Object.entries(relationReaders).map(([key, loader]) => [
    key,
    readerPanel(loader),
  ]),
);

const viewsByEntity = new Map<string, IRelationView[]>();

function resolveRelations(
  scope: IRelationScope,
  configured: readonly IRelationSection[],
) {
  const key = entityKey(scope);
  let views = viewsByEntity.get(key);
  if (!views) {
    views = relationViews(relationCatalog, scope);
    viewsByEntity.set(key, views);
  }

  const remaining = new Map(views.map((view) => [view.id, view]));
  for (const section of configured) {
    if (remaining.delete(section.id)) continue;
    const matches = views.filter(
      (view) => view.source.name === section.id && !view.outgoing,
    );
    const match = matches.length === 1 ? matches[0] : undefined;
    if (match) remaining.delete(match.id);
  }

  const sections = [...configured];
  const titles = new Set(sections.map((section) => section.title));
  for (const view of remaining.values()) {
    const Panel = panels.get(entityKey(view.source));
    if (!Panel)
      throw new Error("Missing admin reader for " + entityKey(view.source));
    let title = view.title;
    if (titles.has(title))
      title = displayName(view.source.module) + " · " + title;
    if (titles.has(title))
      title += " (" + view.source.title + " · " + view.field.label + ")";
    titles.add(title);
    sections.push({
      id: view.id,
      title,
      content: (
        <Suspense fallback={<p role="status">Loading records…</p>}>
          <Panel scope={scope} view={{ ...view, title }} />
        </Suspense>
      ),
    });
  }
  return sections;
}

export function AdminRelationsProvider({ children }: { children: ReactNode }) {
  return (
    <AdminRelationsContext.Provider value={resolveRelations}>
      {children}
    </AdminRelationsContext.Provider>
  );
}
