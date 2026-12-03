"use client";

import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useMemo,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { workflowResources } from "@sps/crm/frontend/component/src/lib/admin/workflow/resources";
import { isEditableOrderFileLink } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import {
  AdminRelationsContext,
  AdditionalRelations,
  type IRelationScope,
  type IRelationSection,
} from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { Component as Table } from "@sps/shared-frontend-components/singlepage/admin-v2/table/Component";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import { TableRowSelection } from "@sps/shared-frontend-components/singlepage/admin-v2/table/TableRowSelection";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import { Component as TableRow } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Component";
import { RowFields } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Fields";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@sps/shared-ui-shadcn";
import { relationCatalog } from "./catalog";
import {
  endpointForms,
  orderFilesRelation,
  relationControls,
  reverseRelationPanels,
} from "./forms";
import { relationReaders } from "./readers";
import { auditRelationKeys } from "./relation-forms";
import {
  entityKey,
  relationFilters,
  relationFormDefaults,
  relationViews,
  resolvedField,
} from "./views";
import type {
  IEndpointProps,
  IRelationControls,
  IRelationEntity,
  IRelationField,
  IRelationView,
  IRowEndpoint,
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
const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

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
  endpointOptions?: Pick<IEndpointProps, "providerIdentity" | "readOnly">,
) {
  if (typeof value !== "string" || !value) return "—";
  const route = entityKey(entity);
  if (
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
  const Endpoint = showEndpoint ? endpointForms.get(route) : undefined;
  if (Endpoint) {
    const label = "label" in entity ? String(entity.label) : entity.name;
    return (
      <Sheet>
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
      </Sheet>
    );
  }
  return <span className="break-all font-mono">{value}</span>;
}

function relationColumns(scope: IRelationScope, view: IRelationView) {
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
    const candidates = visibleFields.filter((item) => item.column === column);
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
        return identifier(target, value, scope.language, showEndpoint, {
          providerIdentity: target.column === "providerIdentityId",
          readOnly:
            entityKey(source) === orderFilesRelation &&
            !isEditableOrderFileLink(row),
        });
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
  row: { id: string },
  language: string,
  showRole: boolean,
  readOnly = false,
): IRowEndpoint | undefined {
  if (!field) return;
  const id: unknown = Reflect.get(row, field.column);
  const key = entityKey(field);
  const Endpoint = endpointForms.get(key);
  if (!Endpoint || typeof id !== "string" || !id) return;

  const name = field.name.replaceAll("-", " ");
  return {
    label: showRole
      ? field.label
      : name.charAt(0).toUpperCase() + name.slice(1),
    render: () => (
      <Suspense fallback={<p role="status">Loading record…</p>}>
        <Endpoint
          id={id}
          language={language}
          readOnly={readOnly}
          providerIdentity={
            key === "rbac/identity" &&
            providerVariants.has(Reflect.get(row, "variant"))
          }
        />
      </Suspense>
    ),
  };
}

interface IRelationRowProps extends IPanelProps {
  data: { id: string };
  columns: readonly IReadOnlyTableColumn<{ id: string }>[];
  controls?: IRelationControls;
  onDelete?: (id: string) => Promise<unknown>;
}

const RelationRow = memo(function RelationRow({
  view,
  scope,
  data,
  columns,
  controls,
  onDelete,
}: IRelationRowProps) {
  const { source } = view;
  const leftField = resolvedField(source.fields, data, source.left);
  const isOrderFile = entityKey(source) === orderFilesRelation;
  const receiptFileId: unknown = isOrderFile
    ? Reflect.get(data, "privateReceiptFileId")
    : undefined;
  const rightColumn =
    typeof receiptFileId === "string" &&
    receiptFileId &&
    (entityKey(scope) !== "file-storage/file" || scope.id === receiptFileId)
      ? "privateReceiptFileId"
      : source.right;
  const rightField = resolvedField(source.fields, data, rightColumn);
  const showRole = leftField?.name === rightField?.name;
  const left = rowEndpoint(leftField, data, scope.language, showRole);
  const right = rowEndpoint(
    rightField,
    data,
    scope.language,
    showRole,
    isOrderFile && !isEditableOrderFileLink(data),
  );
  const editable = controls?.canEdit(data) ?? false;
  const Editor = controls?.Editor;
  const deleteRow = useCallback(() => onDelete?.(data.id), [data.id, onDelete]);

  return (
    <TableRow
      module={source.module}
      name={source.name}
      type={source.kind}
      language={scope.language}
      isServer={false}
      variant="admin-v2-table-row"
      data={data}
      readOnly={!editable}
      adminForm={
        editable && Editor
          ? () => <Editor data={data} scope={scope} />
          : undefined
      }
      leftModelAdminForm={left?.render}
      leftModelAdminFormLabel={left?.label}
      rightModelAdminForm={right?.render}
      rightModelAdminFormLabel={right?.label}
      onDelete={editable ? deleteRow : undefined}
    >
      <RowFields
        fields={columns.map(({ label, cell }) => ({
          label,
          value: cell(data),
        }))}
      />
    </TableRow>
  );
});

interface IRecordsProps extends IPanelProps {
  useRecords: UseRelationRecords;
}

function Records({
  scope,
  view,
  useRecords,
  controls,
  onDelete,
}: IRecordsProps & Pick<IRelationRowProps, "controls" | "onDelete">) {
  const { source } = view;
  const columns = useMemo(() => relationColumns(scope, view), [scope, view]);
  const searchableFields = useMemo(() => {
    const fields: IReadOnlyTableSearchField[] = [
      { column: "id", match: "uuid" },
    ];
    for (const column of new Set(
      source.fields.filter(({ many }) => !many).map(({ column }) => column),
    )) {
      fields.push({ column, match: "uuid" });
    }
    if (source.roleColumn)
      fields.push({ column: source.roleColumn, match: "text" });
    return fields;
  }, [source]);
  const Editor = controls?.Editor;
  return (
    <PaginatedTable
      module={source.module}
      name={source.name}
      type={source.kind}
      language={scope.language}
      isServer={false}
      title={view.title}
      useRecords={useRecords}
      searchableFields={searchableFields}
      readOnly={!controls}
      adminForm={
        Editor
          ? () => (
              <Editor
                initialValues={relationFormDefaults(view, scope.id)}
                scope={scope}
              />
            )
          : undefined
      }
      apiProps={{
        params: {
          filters: relationFilters(view, scope.id),
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      }}
      renderRows={(rows) => (
        <Table
          language={scope.language}
          isServer={false}
          variant="admin-v2-table"
          data={rows}
        >
          {controls && onDelete && (
            <TableRowSelection
              rowIds={rows.filter(controls.canEdit).map(({ id }) => id)}
              onDelete={onDelete}
            />
          )}
          {rows.map((data) => (
            <RelationRow
              key={data.id}
              data={data}
              scope={scope}
              view={view}
              columns={columns}
              controls={controls}
              onDelete={onDelete}
            />
          ))}
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No records</p>
          )}
        </Table>
      )}
    />
  );
}

function EditableRecords({
  controls,
  ...props
}: IRecordsProps & { controls: IRelationControls }) {
  const { mutateAsync } = controls.useDelete();
  const onDelete = useCallback(
    (id: string) => mutateAsync({ id }),
    [mutateAsync],
  );
  return <Records {...props} controls={controls} onDelete={onDelete} />;
}

function readerPanel(key: string, loader: LoadReader) {
  return lazy(async () => {
    const [useRecords, controls] = await Promise.all([
      loader(),
      relationControls.get(key)?.(),
    ]);
    return {
      default: function RelationRecords(props: IPanelProps) {
        return controls ? (
          <EditableRecords
            {...props}
            useRecords={useRecords}
            controls={controls}
          />
        ) : (
          <Records {...props} useRecords={useRecords} />
        );
      },
    };
  });
}

const panels = new Map<string, LazyExoticComponent<ComponentType<IPanelProps>>>(
  Object.entries(relationReaders).map(([key, loader]) => [
    key,
    readerPanel(key, loader),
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
    if (match) {
      const sourceKey = entityKey(match.source);
      if (
        auditRelationKeys.has(sourceKey) ||
        sourceKey === orderFilesRelation
      ) {
        continue;
      }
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
    const ReversePanel = reverseRelationPanels.get(
      key + ":" + entityKey(view.source),
    );
    const Panel = panels.get(entityKey(view.source));
    if (!Panel && !ReversePanel)
      throw new Error("Missing admin reader for " + entityKey(view.source));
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
            Panel && (
              <Panel
                scope={scope}
                view={grouped ? { ...view, title: view.source.title } : view}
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
