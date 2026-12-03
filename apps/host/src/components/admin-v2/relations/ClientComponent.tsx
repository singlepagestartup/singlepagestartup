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
import { entityKey, relationFilters, relationViews } from "./views";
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
  const { source, fields, outgoing } = view;
  const visibleFields = outgoing
    ? fields
    : source.fields.filter(
        (item) =>
          !fields.includes(item) || (fields.length > 1 && !!source.roleColumn),
      );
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

  if (!outgoing && fields.length > 1 && !source.roleColumn) {
    columns.push({
      label: "Variant",
      cell: (row) => {
        const roles = fields.filter(
          (field) => Reflect.get(row, field.column) === scope.id,
        );
        const others = fields.filter((field) => {
          const value = Reflect.get(row, field.column);
          return typeof value === "string" && value && value !== scope.id;
        });
        return (
          <>
            {roles
              .map((field) => field.label.replace(/ Subject$/, ""))
              .join(", ") || "—"}
            {others.map((field) => (
              <div key={field.column} className="text-sm">
                {field.label} ·{" "}
                {identifier(
                  field,
                  Reflect.get(row, field.column),
                  scope.language,
                )}
              </div>
            ))}
          </>
        );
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

  // Keep the module-owned editors, including their create and update actions.
  // When distinct relations lead to the same model, their tables share a tab.
  const remaining = new Set(views);
  interface ITableSection {
    id: string;
    title: string;
    module: string;
    render: (grouped: boolean) => ReactNode;
  }
  const groups = new Map<string, ITableSection[]>();
  function add(peerKey: string, section: ITableSection) {
    const group = groups.get(peerKey);
    if (group) group.push(section);
    else groups.set(peerKey, [section]);
  }
  for (const section of configured) {
    const match = views.find(
      (view) =>
        view.id === section.id ||
        (!view.outgoing && view.source.name === section.id),
    );
    if (match) remaining.delete(match);
    const tableTitle = match?.source.title ?? section.title;
    add(match?.peerKey ?? section.id, {
      id: section.id,
      title: match?.title ?? section.title,
      module: match?.peerModule ?? scope.module,
      render: (grouped) =>
        grouped ? (
          <section aria-label={tableTitle}>
            <h3 className="mb-2 font-semibold">{tableTitle}</h3>
            {section.content}
          </section>
        ) : (
          section.content
        ),
    });
  }
  for (const view of remaining) {
    const Panel = panels.get(entityKey(view.source));
    if (!Panel)
      throw new Error("Missing admin reader for " + entityKey(view.source));
    add(view.peerKey, {
      id: view.id,
      title: view.title,
      module: view.peerModule,
      render: (grouped) => (
        <Suspense fallback={<p role="status">Loading records…</p>}>
          <Panel
            scope={scope}
            view={grouped ? { ...view, title: view.source.title } : view}
          />
        </Suspense>
      ),
    });
  }
  const labels = new Map<string, number>();
  for (const [first] of groups.values())
    labels.set(first.title, (labels.get(first.title) ?? 0) + 1);
  return Array.from(groups.values(), (sections) => {
    const first = sections[0];
    const title =
      labels.get(first.title) === 1
        ? first.title
        : first.title + " · " + first.module;
    return {
      id: first.id,
      title,
      content:
        sections.length === 1 ? (
          first.render(false)
        ) : (
          <div className="space-y-5">
            {sections.map((section) => (
              <div key={section.id}>{section.render(true)}</div>
            ))}
          </div>
        ),
    };
  });
}

export function AdminRelationsProvider({ children }: { children: ReactNode }) {
  return (
    <AdminRelationsContext.Provider value={resolveRelations}>
      {children}
    </AdminRelationsContext.Provider>
  );
}
