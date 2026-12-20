/**
 * BDD Suite: SPS record attribute audit.
 * Given public views, Studio previews and admin bindings,
 * when the audit reads their JSX, it reports missing or conflicting identities
 * at the affected element, preserving valid nested records and empty states.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkRecordAttributes } from "./record-attributes.mjs";

const model = "libs/modules/host/models/widget";
const relation = "libs/modules/host/relations/pages-to-widgets";
const base = "frontend/component/src/lib/singlepage";
const placement = `${relation}/${base}/default/Component.tsx`;
const widget = `${model}/${base}/default/Component.tsx`;
const contract = `
  import type {IComponentPropsExtended as View} from "@sps/shared-frontend-components/singlepage/default/interface";
  export interface IComponentPropsExtended extends View<IModel, typeof variant, IComponentProps> {}
`;

function audit(t, files) {
  const root = mkdtempSync(join(tmpdir(), "sps-record-attributes-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const owner of [model, relation])
    mkdirSync(join(root, owner), { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return checkRecordAttributes(root, Object.keys(files));
}

test("accepts a placement, its child, a delegated view and a preview without a stored record", (t) => {
  const result = audit(t, {
    [placement]: `export const View = () => (
      <div data-module="host" data-relation="pages-to-widgets" data-id={props.data.id} data-variant={props.variant}>
        <button data-module="host" data-model="widget" data-id={child.id} data-variant={child.variant} />
      </div>
    );`,
    [widget]: `export function Component(props: IComponentPropsExtended) { return <Presentation {...props} />; }`,
    [join(dirname(widget), "interface.ts")]: contract,
    "apps/studio/modules/host/widget/singlepage/empty/Component.tsx":
      '<p data-module="host" data-model="widget" data-variant="empty" />',
  });
  assert.equal(result.elements, 3);
  assert.deepEqual(result.violations, []);
});

test("rejects foreign keys, empty IDs and two kinds on the same element", (t) => {
  const { violations } = audit(t, {
    [placement]: `<>
      <div data-module="host" data-relation="pages-to-widgets" data-id={props.data.widgetId} data-variant={props.variant}/>
      <div data-module="host" data-relation="pages-to-widgets" data-id={props.data?.id || ""} data-variant={props.variant}/>
      <div data-module="host" data-relation="pages-to-widgets" data-model="widget" data-id={props.data.id} data-variant={props.variant}/>
    </>`,
  });
  assert.deepEqual(
    violations.map(({ line }) => line),
    [2, 3, 4],
  );
  assert.match(violations[0].message, /endpoint/);
  assert.match(violations[1].message, /empty data-id/);
  assert.match(violations[2].message, /exactly one/);
});

test("checks each root, including conditional attributes and a Startup view with no markers", (t) => {
  const startup = widget.replace("/singlepage/", "/startup/");
  const { violations } = audit(t, {
    [widget]: `<>
      <div {...(id && {"data-module": "host", "data-model": "widget", "data-id": id})} />
      <div data-module="host" data-variant={variant} data-model="widget" />
    </>`,
    [startup]: `export function Component(props: IComponentPropsExtended) {return (<article>{props.data.title}</article>);}`,
    [join(dirname(startup), "interface.ts")]: contract,
  });
  assert.equal(violations.length, 3);
  assert.match(violations[0].message, /data-variant/);
  assert.match(violations[1].message, /data-id/);
  assert.equal(violations[2].file, startup);
  assert.match(violations[2].message, /unmarked/);
});

test("flags a copied owner, a stored variant substituted for the selected one and a relation bound as a model", (t) => {
  const result = audit(t, {
    [widget]:
      '<section data-module="host" data-relation="pages-to-widgets" data-id={props.data.id} data-variant={props.data.variant} />',
    [join(dirname(widget), "interface.ts")]: contract,
    [`${relation}/${base}/admin-v2/form/ClientComponent.tsx`]: `
      import {Component as SharedForm} from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
      const editor = <SharedForm module="host" name="pages-to-widgets" id={props.data.id} />;`,
  });
  assert.equal(result.admin, 1);
  assert.equal(result.violations.length, 3);
  assert.match(result.violations[0].message, /selected variant/);
  assert.match(result.violations[1].message, /host\/model\/widget/);
  assert.match(result.violations[2].message, /type="relation"/);
});

test("checks shared Admin row branches and leaves collection containers without a record ID", (t) => {
  const shared = "libs/shared/frontend/components/src/lib/singlepage";
  const identity =
    'data-module={props.module} data-variant={props.variant} {...(relation ? {"data-relation": props.name} : {"data-model": props.name})}';
  const { violations } = audit(t, {
    [`${shared}/admin/table/Component.tsx`]: `<div ${identity} />`,
    [`${shared}/admin/table-row/Component.tsx`]: `<div ${identity} />`,
    [`${shared}/admin-v2/table-row/ClientComponent.tsx`]: `<div ${identity} data-id={props.data.id} />`,
    [`${shared}/admin-v2/form/ClientComponent.tsx`]: `<div ${identity.replace("data-model", "data-relation")} data-id={props.id} />`,
  });
  assert.equal(violations.length, 2);
  assert.match(violations[0].message, /data-id/);
  assert.match(violations[1].message, /record type/);
});

test("rejects a copied app module, a lone ID and display keys used as IDs", (t) => {
  const { violations } = audit(t, {
    "libs/modules/host/frontend/component/src/lib/app/index.tsx":
      '<div data-module="crm" />',
    [widget]: `<>
      <article data-id={props.data.id} />
      <div data-module="host" data-model="widget" data-variant={variant} data-id={index}/>
      <div data-module="host" data-model="widget" data-variant={variant} data-id={props.data.slug}/>
    </>`,
  });
  assert.equal(violations.length, 4);
  assert.match(violations[0].message, /data-module="host"/);
  assert.match(violations[1].message, /exactly one/);
  assert.match(violations[2].message, /list index/);
  assert.match(violations[3].message, /slug/);
});
