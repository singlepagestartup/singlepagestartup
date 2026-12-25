"use client";

import {
  Suspense,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import {
  AdminRelationsContext,
  AdditionalRelations,
  type IRelationScope,
  type IRelationSection,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import type {
  IAdminRelationEndpointProps,
  IAdminRelationRecord,
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
  IRelationEndpoint,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { IAdminRelationBinding } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import {
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@sps/shared-ui-shadcn";
import { relationCatalog } from "./catalog";
import { endpointForm, relationBinding, reverseRelationPanels } from "./forms";
import {
  entityKey,
  relationFilters,
  relationFormDefaults,
  relationViews,
  resolvedField,
} from "./views";
import type {
  IRelationEntity,
  IRelationField,
  IRelationView,
} from "./interface";
import { FormDialog } from "@sps/shared-frontend-components/singlepage/admin/form/FormDialog";

interface IPanelProps {
  scope: IRelationScope;
  view: IRelationView;
  binding: IAdminRelationBinding;
}

const detailRoutes = new Set([
  "billing/transaction",
  "billing/wallet",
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

function identifier(
  entity: IRelationEntity,
  value: unknown,
  language: string,
  showEndpoint = false,
  endpointOptions?: Pick<
    IAdminRelationEndpointProps,
    "providerIdentity" | "readOnly"
  >,
) {
  if (typeof value !== "string" || !value) return "—";
  const route = entityKey(entity);
  const Endpoint = showEndpoint
    ? endpointForm(entity.module, entity.name)
    : undefined;
  if (
    !Endpoint &&
    entity.kind === "relation" &&
    referencedRelations.has(route) &&
    !detailRoutes.has(route)
  ) {
    return <LinkedRelation entity={entity} id={value} language={language} />;
  }
  if (detailRoutes.has(route))
    return (
      <Link
        className="break-all font-mono hover:underline"
        href={`/${language}${ADMIN_BASE_PATH}/${route}/${encodeURIComponent(value)}`}
      >
        {value}
      </Link>
    );
  if (Endpoint) {
    const label = "label" in entity ? String(entity.label) : entity.name;
    return (
      <FormDialog sheet>
        <SheetTrigger className="break-all text-left font-mono hover:underline">
          {value}
        </SheetTrigger>
        <SheetContent
          side="right"
          className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
        >
          <SheetTitle className="sr-only">{label}</SheetTitle>
          <SheetDescription className="sr-only">{value}</SheetDescription>
          <Suspense fallback={<p role="status">Loading record…</p>}>
            <Endpoint
              id={value}
              language={language}
              providerIdentity={endpointOptions?.providerIdentity}
              readOnly={endpointOptions?.readOnly}
            />
          </Suspense>
        </SheetContent>
      </FormDialog>
    );
  }
  return <span className="break-all font-mono">{value}</span>;
}

function relationColumns(
  scope: IRelationScope,
  view: IRelationView,
  binding: IAdminRelationBinding,
) {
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
      cell: (row) => identifier(source, row.id, scope.language, true),
    });
  for (const column of new Set(visibleFields.map((item) => item.column))) {
    // Incoming views exclude the current model from visibleFields. A
    // polymorphic column still needs that model to resolve its discriminator.
    const candidates = source.fields.filter((item) => item.column === column);
    columns.push({
      label: candidates.length === 1 ? candidates[0].label : "External widget",
      cell: (row) => {
        const target = resolvedField(candidates, row, column);
        if (!target) return "—";
        const value: unknown = Reflect.get(row, column);
        const showEndpoint = column !== source.left && column !== source.right;
        if (target.many && Array.isArray(value)) {
          return value.length ? (
            <ul>
              {value.map((id) => (
                <li key={id}>
                  {identifier(target, id, scope.language, showEndpoint)}
                </li>
              ))}
            </ul>
          ) : (
            "—"
          );
        }
        return identifier(
          target,
          value,
          scope.language,
          showEndpoint,
          binding.getFieldEndpointProps?.(target.column, row),
        );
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
                  field.column !== source.left && field.column !== source.right,
                )}
              </div>
            ))}
          </>
        );
      },
    });
  }

  return columns;
}

function rowEndpoint(
  field: IRelationField | undefined,
  row: IAdminRelationRecord,
  language: string,
  showRole: boolean,
  options?: Pick<IAdminRelationEndpointProps, "providerIdentity" | "readOnly">,
): IRelationEndpoint | undefined {
  if (!field) return;
  const id: unknown = Reflect.get(row, field.column);
  const Endpoint = endpointForm(field.module, field.name);
  if (!Endpoint || typeof id !== "string" || !id) return;

  const name = field.name.replaceAll("-", " ");
  return {
    label: showRole
      ? field.label
      : name.charAt(0).toUpperCase() + name.slice(1),
    render: () => (
      <Suspense fallback={<p role="status">Loading record…</p>}>
        <Endpoint id={id} language={language} {...options} />
      </Suspense>
    ),
  };
}

function RelationPanel({ scope, view, binding }: IPanelProps) {
  const { source } = view;
  const columns = useMemo(
    () => relationColumns(scope, view, binding),
    [scope, view, binding],
  );
  const searchableFields = useMemo(() => {
    const fields: IReadOnlyTableSearchField[] = [
      { column: "id", match: "uuid" },
    ];
    for (const column of new Set(
      source.fields.filter(({ many }) => !many).map(({ column }) => column),
    )) {
      fields.push({ column, match: "uuid" });
    }
    if (source.roleColumn) {
      fields.push({ column: source.roleColumn, match: "text" });
    }
    return fields;
  }, [source]);
  const getEndpoints = useCallback(
    (data: IAdminRelationRecord) => {
      const options = binding.getEndpointOptions?.(scope, data);
      const leftField = resolvedField(source.fields, data, source.left);
      const rightField = resolvedField(
        source.fields,
        data,
        options?.rightColumn ?? source.right,
      );
      const showRole = leftField?.name === rightField?.name;
      return {
        left: rowEndpoint(leftField, data, scope.language, showRole),
        right: rowEndpoint(
          rightField,
          data,
          scope.language,
          showRole,
          options?.rightProps,
        ),
      };
    },
    [scope, source, binding],
  );
  const { Table, renderForm, canEdit, editable } = binding;
  return (
    <Table
      scope={scope}
      module={source.module}
      name={source.name}
      type={source.kind}
      language={scope.language}
      title={view.title}
      columns={columns}
      getEndpoints={getEndpoints}
      searchableFields={searchableFields}
      edit={
        editable !== false && renderForm
          ? { form: renderForm, canEdit: canEdit ?? alwaysEditable }
          : undefined
      }
      initialValues={relationFormDefaults(view, scope.id)}
      apiProps={{
        params: {
          filters: relationFilters(view, scope.id),
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      }}
    />
  );
}

function alwaysEditable() {
  return true;
}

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
    if (
      match &&
      relationBinding(match.source.module, match.source.name)?.replaceConfigured
    ) {
      continue;
    }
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
    const binding = relationBinding(view.source.module, view.source.name);
    const ReversePanel = reverseRelationPanels.get(
      key + ":" + entityKey(view.source),
    );
    if (!binding && !ReversePanel)
      throw new Error("Missing admin table for " + entityKey(view.source));
    add(view.peerKey, {
      id: view.id,
      title: view.title,
      module: view.peerModule,
      render: (grouped) => (
        <Suspense fallback={<p role="status">Loading records…</p>}>
          {ReversePanel ? (
            <section aria-label={view.source.title}>
              {grouped && (
                <h3 className="mb-2 font-semibold">{view.source.title}</h3>
              )}
              <ReversePanel id={scope.id} language={scope.language} />
            </section>
          ) : (
            binding && (
              <RelationPanel
                scope={scope}
                view={grouped ? { ...view, title: view.source.title } : view}
                binding={binding}
              />
            )
          )}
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
