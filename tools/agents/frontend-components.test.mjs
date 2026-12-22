/**
 * BDD Suite: frontend variant contracts.
 * Given model, relation, Host and Studio sources with layered registries
 * When the checker reads the workspace or a selected owner's working files
 * Then it distinguishes invalid registrations, view boundaries and runtime paths from valid compositions.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkFrontendComponents } from "./frontend-components.mjs";

const model = "libs/modules/host/models/layout/frontend/component/src/lib";
const widget =
  "libs/modules/website-builder/models/widget/frontend/component/src/lib";
const studio = "apps/studio/modules/website-builder/widget";

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "sps-frontend-components-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    const fullPath = join(root, path);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content);
  }
  return root;
}

function variant(root, layer, name, view, interfaceSource) {
  const path = `${root}/${layer}/${name}`;
  return {
    [`${path}/interface.ts`]:
      interfaceSource ??
      `export const variant = '${name}' as const; export interface IComponentProps { variant: typeof variant; }`,
    [`${path}/index.tsx`]: 'export { Component } from "./Component";',
    [`${path}/Component.tsx`]:
      view ?? "export function Component() { return <section />; }",
  };
}

function layer(root, name, variants) {
  const path = `${root}/${name}`;
  const registrations = variants.map(
    (variant, index) =>
      `import { Component as V${index} } from './${variant}';`,
  );
  const types = variants.map(
    (variant, index) =>
      `import type { IComponentProps as P${index} } from './${variant}/interface';`,
  );
  return {
    [`${path}/variants.ts`]: `${registrations.join("\n")}\nexport const variants = { ${variants.map((variant, index) => `'${variant}': V${index}`).join(", ")} };`,
    [`${path}/interface.ts`]: `${types.join("\n")}\nexport type IComponentProps = ${variants.map((_, index) => `P${index}`).join(" | ") || "never"};`,
  };
}

function publicEntry(root) {
  return {
    [`${root}/variants.ts`]: `import { variants as base } from './singlepage/variants'; import { variants as startup } from './startup/variants'; export const variants = {...base, ...startup};`,
    [`${root}/interface.ts`]: `import type { IComponentProps as Base } from './singlepage/interface'; import type { IComponentProps as Startup } from './startup/interface'; export type IComponentProps = Exclude<Base, {variant: Startup['variant']}> | Startup;`,
    [`${root}/index.tsx`]: `import { variants } from './variants'; export function Component(props) { if (!Object.hasOwn(variants, props.variant)) return null; const View = variants[props.variant]; return <View {...props}/>; }`,
  };
}

function validModel(root) {
  return {
    ...publicEntry(root),
    ...layer(root, "singlepage", ["default", "find"]),
    ...layer(root, "startup", ["default", "extra"]),
    ...variant(root, "singlepage", "default"),
    ...variant(
      root,
      "startup",
      "default",
      undefined,
      `export const variant='default' as const; export interface IComponentProps { variant: typeof variant; title: string; }`,
    ),
    ...variant(root, "startup", "extra"),
    [`${root}/singlepage/find/interface.ts`]: `export const variant = 'find' as const; export interface IComponentProps { variant: typeof variant; children: Function; }`,
    [`${root}/singlepage/find/index.ts`]:
      "export function Component(props) { return props.children({data: []}); }",
  };
}

function rules(result, level = "violations") {
  return result[level].map(({ rule }) => rule);
}

test("accepts layered overrides, extra variants, data-only readers and neutral helpers", (t) => {
  const files = {
    ...validModel(model),
    [`${model}/singlepage/default/Parts/interface.ts`]:
      "export interface IComponentProps { title: string; }",
    [`${model}/singlepage/default/Parts/Component.tsx`]:
      "export function Component() { return <span/>; }",
    "apps/host/app/global-error.tsx":
      "export default function ErrorPage() { return <main>Failure</main>; }",
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.equal(result.variants, 4);
  assert.deepEqual(result.violations, []);
  assert.deepEqual(result.review, []);
});

test("reports a wrong literal, missing layer union member, unregistered variant and unsafe public dispatch", (t) => {
  const files = {
    ...validModel(model),
    ...variant(model, "singlepage", "orphan"),
    [`${model}/singlepage/default/interface.ts`]: `export const variant='wrong' as const; export type IComponentProps = {variant: typeof variant};`,
    [`${model}/singlepage/interface.ts`]: `import type {IComponentProps as FindProps} from './find/interface'; export type IComponentProps = FindProps;`,
    [`${model}/index.tsx`]: `import { variants } from './variants'; export function Component(props) { const Child = variants[props.variant]; return Child ? <Child {...props}/> : null; }`,
    [`${model}/variants.ts`]: `import {variants as base} from './singlepage/variants'; import {variants as startup} from './startup/variants'; export const variants = {...startup,...base};`,
    [`${model}/interface.ts`]: `import type {IComponentProps as Base} from './singlepage/interface'; import type {IComponentProps as Startup} from './startup/interface'; export type IComponentProps = Base | Startup;`,
  };
  const result = checkFrontendComponents(fixture(t, files), [
    `${model}/singlepage/default/interface.ts`,
  ]);
  assert.deepEqual(
    new Set(rules(result)),
    new Set([
      "variant-literal",
      "variant-union",
      "unregistered-variant",
      "own-variant-key",
      "effective-registry",
      "effective-props",
    ]),
  );
  const missing = result.violations.find(
    ({ rule }) => rule === "unregistered-variant",
  );
  assert.equal(missing.path, `${model}/singlepage/orphan/interface.ts`);
  assert.equal(missing.variant, "orphan");
});

test("recognizes typed key maps, computed keys and literal reexports", (t) => {
  const path = `${model}/singlepage/directory`;
  const files = {
    ...publicEntry(model),
    [`${model}/singlepage/variants.ts`]: `import { Component as Directory } from './directory'; import { Component as Single, variant } from './avatar'; export const variants = {'a': Directory, 'b': Directory, [variant]: Single};`,
    [`${model}/singlepage/interface.ts`]: `import type {IComponentProps as A} from './directory/interface'; import type {IComponentProps as B} from './avatar/interface'; export type IComponentProps = A | B;`,
    ...layer(model, "startup", []),
    [`${path}/index.tsx`]: 'export { Component } from "./Component";',
    [`${path}/Component.tsx`]:
      "export function Component() { return <section/>; }",
    [`${path}/interface.ts`]: `export const keys = {a: 'one', b: 'two'} as const; type DirectoryVariant = keyof typeof keys; export type IComponentProps = {[K in DirectoryVariant]: {variant:K}}[DirectoryVariant];`,
    [`${model}/singlepage/avatar/index.tsx`]: `export {variant} from './interface'; export {Component} from './Component';`,
    [`${model}/singlepage/avatar/Component.tsx`]:
      "export function Component() {return <section/>}",
    [`${model}/singlepage/avatar/interface.ts`]: `import {name} from './constants'; export const variant=name; export interface IComponentProps {variant:typeof variant;}`,
    [`${model}/singlepage/avatar/constants.ts`]:
      "export {name} from './value';",
    [`${model}/singlepage/avatar/value.ts`]: "export const name = 'avatar';",
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.equal(result.variants, 2);
  assert.deepEqual(result.violations, []);
  assert.deepEqual(result.review, []);
});

test("detects reader props, aliases and rest objects passed to a client view while accepting explicit fields", (t) => {
  const path = `${model}/singlepage/default`;
  const files = {
    ...publicEntry(model),
    ...layer(model, "singlepage", ["default"]),
    ...layer(model, "startup", []),
    ...variant(
      model,
      "singlepage",
      "default",
      `
      import { Component as Interactive } from './ClientComponent';
      export function Component(props: IComponentProps) {
        const alias = props as IComponentProps;
        const {language, ...rest} = alias;
        const copied = {...alias, caption: 'copy'};
        return <><Interactive {...props}/><Interactive {...alias}/><Interactive {...rest}/><Interactive {...copied}/><Interactive language={language} data={props.data}/><Interactive {...getFields(props)}/></>;
      }`,
    ),
    [`${path}/ClientComponent.tsx`]: `'use client'; export function Component() {return null;}`,
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.deepEqual(rules(result), Array(4).fill("client-props-spread"));
  assert.deepEqual(rules(result, "review"), ["client-props-trace"]);
  assert.ok(
    result.violations.every(
      ({ variant, path }) =>
        variant === "default" && path.endsWith("/Component.tsx"),
    ),
  );
});

test("checks client view roles and nested production SPS runtime without applying it to Studio fixtures", (t) => {
  const files = {
    ...publicEntry(model),
    ...layer(model, "singlepage", ["default"]),
    ...layer(model, "startup", []),
    ...variant(
      model,
      "singlepage",
      "default",
      `
      'use client';
      import { Component as Widget } from '@sps/website-builder/models/widget/frontend/component';
      export function Component(props) {return <><Widget isServer={true}/><Widget/><Widget isServer={false}/><Widget isServer={props.isServer}/><Widget isServer={false} {...props}/></>;}`,
    ),
    ...publicEntry(studio),
    ...layer(studio, "singlepage", ["default", "row"]),
    ...layer(studio, "startup", []),
    ...variant(
      studio,
      "singlepage",
      "default",
      `'use client'; import { Component as Row } from '../row'; export function Component() {return <Row/>;}`,
    ),
    ...variant(studio, "singlepage", "row"),
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.equal(
    rules(result).filter((rule) => rule === "component-view-runtime").length,
    2,
  );
  assert.equal(
    rules(result).filter((rule) => rule === "client-runtime").length,
    2,
  );
  assert.deepEqual(rules(result, "review"), [
    "client-runtime-trace",
    "client-runtime-trace",
  ]);
});

test("allows landmarks in document shells but reports main and role=main in composable Widgets", (t) => {
  const files = {
    ...publicEntry(model),
    ...layer(model, "singlepage", ["default"]),
    ...layer(model, "startup", []),
    ...variant(
      model,
      "singlepage",
      "default",
      "export function Component(){return <main><section/></main>}",
    ),
    ...publicEntry(widget),
    ...layer(widget, "singlepage", ["default"]),
    ...layer(widget, "startup", []),
    ...variant(
      widget,
      "singlepage",
      "default",
      "export function Component(){return <><main/><div role={'main'}/></>}",
    ),
    "apps/host/app/global-not-found.tsx":
      "export default function NotFound(){return <main/>}",
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.deepEqual(rules(result), ["widget-main", "widget-main"]);
  assert.ok(result.violations.every(({ path }) => path.startsWith(widget)));
});

test("flags positional keys on mapped table rows and accepts record IDs", (t) => {
  const name = "admin-v2/table";
  const files = {
    ...publicEntry(model),
    ...layer(model, "singlepage", [name]),
    ...layer(model, "startup", []),
    ...variant(
      model,
      "singlepage",
      name,
      `export function Component({data}) {
         return <>{data.map((entity, position) => <AdminTableRow key={position} data={entity} />)}
         {data.map((entity, position) => <AdminTableRow key={entity.id || String(position)} data={entity} />)}
         {data.map(entity => <AdminTableRow key={entity.id} data={entity} />)}
         {[0, 1].map((item, index) => <div key={index} />)}</>;
       }`,
    ),
  };
  const result = checkFrontendComponents(fixture(t, files), Object.keys(files));
  assert.deepEqual(rules(result), [
    "admin-row-index-key",
    "admin-row-index-key",
  ]);
});

test("checks tracked owners by default and includes new siblings when selecting an owner file", (t) => {
  const tracked = validModel(model);
  const files = {
    ...tracked,
    ...variant(model, "singlepage", "orphan"),
    ...variant(widget, "singlepage", "unrelated"),
    "apps/studio/modules/rbac/shared.tsx": "export const value = 1;",
  };
  const root = fixture(t, files);
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "--", ...Object.keys(tracked)], { cwd: root });
  assert.deepEqual(checkFrontendComponents(root).violations, []);
  const selected = checkFrontendComponents(root, [
    join(root, model, "singlepage/default/Component.tsx"),
  ]);
  assert.deepEqual(rules(selected), ["unregistered-variant"]);
  assert.equal(selected.violations[0].variant, "orphan");
  assert.deepEqual(
    checkFrontendComponents(root, ["apps/studio/modules/rbac/shared.tsx"])
      .violations,
    [],
  );
});
