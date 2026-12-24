/**
 * BDD Suite: deferred admin variants in the Host production build.
 * Given an inherited registry, a Startup override and a client reference,
 * when a visitor renders a public view and then opens the admin form,
 * only the latter needs the admin chunk. Mixed exports stay available.
 */
import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import test from "node:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import webpack from "webpack";
import host from "../../apps/host/next.config.js";

async function render(Component, props) {
  const stream = await renderToReadableStream(createElement(Component, props));
  await stream.allReady;
  return new Response(stream).text();
}

for (const declaration of [
  "export function Component({ title }) { return edit(title); }",
  "export const Component = memo(function Component({ title }) { return edit(title); });",
]) {
  test(`a guest needs no admin bundle and Startup still wins with ${declaration.split(" ")[1]} exports`, async (t) => {
    const root = await mkdtemp(join(process.cwd(), ".host-admin-test-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const files = {
      "index.js": `
      import { variants } from "./libs/modules/blog/models/article/frontend/component/src/lib/variants";
      export { Component as Client } from "./libs/modules/blog/models/article/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent";
      export { helper } from "./libs/modules/blog/models/article/frontend/component/src/lib/singlepage/admin/table/client";
      export { variants };`,
      "variants.ts": `
      import { variants as singlepage } from "./singlepage/variants";
      import { variants as startup } from "./startup/variants";
      export const variants = { ...singlepage, ...startup };`,
      "startup/variants.ts": `export const variants = { "admin-table": () => "project" };`,
      "singlepage/variants.ts": `
      import { Component as Form } from "./admin-v2/form";
      import { Component as Details } from "./admin-v2/details";
      import { Component as Table } from "./admin/table";
      import { Component as Default } from "./default";
      export const variants = { default: Default, "admin-v2-form": Form, "admin-v2-details": Details, "admin-table": Table };`,
      "singlepage/default.ts": `export function Component() { return "public"; }`,
      "singlepage/admin-v2/details/index.ts": `export { Component } from "../form/ClientComponent";`,
      "singlepage/admin-v2/form/index.ts": `
      import { createElement } from "react";
      import { Component as Form } from "./ClientComponent";
      export function Component(props) { return createElement(Form, props); }`,
      "singlepage/admin-v2/form/ClientComponent.tsx": `
      "use client";
      import { memo } from "react";
      import { edit } from "admin-editor";
      ${declaration}`,
      "singlepage/admin/table/index.ts": `export function Component() { return "base"; }`,
      "singlepage/admin/table/client.tsx": `
      "use client";
      export function Component() { return "table"; }
      export const helper = () => "available";`,
    };
    for (const [file, contents] of Object.entries(files)) {
      const path =
        file === "index.js"
          ? join(root, file)
          : join(
              root,
              "libs/modules/blog/models/article/frontend/component/src/lib",
              file,
            );
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, contents);
    }
    const output = join(root, "build");
    const config = host.webpack({ module: { rules: [] }, externals: [] });
    const compiler = webpack({
      mode: "production",
      context: root,
      target: "node",
      experiments: { typescript: false },
      entry: "./index.js",
      output: {
        path: output,
        filename: "entry.cjs",
        chunkFilename: "[name].cjs",
        library: { type: "commonjs2" },
      },
      resolve: { extensions: [".ts", ".tsx", ".js"] },
      externals: {
        react: "commonjs react",
        "admin-editor": "commonjs ./editor.cjs",
      },
      module: {
        rules: config.module.rules.filter(({ loader }) =>
          loader?.endsWith("host-admin-loader.mjs"),
        ),
      },
      optimization: { minimize: false },
    });
    const result = await new Promise((resolve, reject) =>
      compiler.run((error, stats) =>
        compiler.close(() => (error ? reject(error) : resolve(stats))),
      ),
    );
    assert.equal(
      result.hasErrors(),
      false,
      result.toString({ all: false, errors: true }),
    );
    const chunks = (await readdir(output)).filter(
      (name) => name.endsWith(".cjs") && name !== "entry.cjs",
    );
    assert.deepEqual(chunks, ["admin.cjs"]);
    const admin = join(output, chunks[0]);
    await rename(admin, admin + ".offline");
    const { variants, helper, Client } = createRequire(import.meta.url)(
      join(output, "entry.cjs"),
    );
    assert.equal(await render(variants.default, {}), "public");
    assert.equal(await render(variants["admin-table"], {}), "project");
    assert.equal(helper(), "available");
    await rename(admin + ".offline", admin);
    await writeFile(
      join(output, "editor.cjs"),
      'exports.edit = title => "edit " + title;',
    );
    assert.equal(
      await render(variants["admin-v2-form"], { title: "Article" }),
      "edit Article",
    );
    assert.equal(await render(Client, { title: "Page" }), "edit Page");

    // React DOM must be able to mount a client exported directly by a view.
    const window = new Window();
    globalThis.window = window;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const rootElement = window.document.createElement("div");
    const client = createRoot(rootElement);
    try {
      await act(async () => {
        client.render(
          createElement(variants["admin-v2-details"], { title: "Execution" }),
        );
      });
      assert.equal(rootElement.textContent, "edit Execution");
    } finally {
      await act(async () => client.unmount());
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
      delete globalThis.window;
      await window.happyDOM.close();
    }
  });
}
