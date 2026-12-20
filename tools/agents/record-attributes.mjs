import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ownerPath =
  /^libs\/modules\/([^/]+)\/(models|relations)\/([^/]+)\/frontend\/component\/src\/lib\/(singlepage|startup)\//;
const adminView =
  /^@sps\/shared-frontend-components\/singlepage\/admin(?:-v2)?\/(?:table|sidebar-item|card|(?:form|select-input|table-row)\/Component)$/;
const sharedAdminView =
  /^libs\/shared\/frontend\/components\/src\/lib\/(?:singlepage|startup)\/admin(?:-v2)?\/(form|table-row|table-controller|table|select-input|card|sidebar-item)\/(?:Client)?Component\.tsx$/;

function attributes(opening, source, branch = "whenTrue") {
  const values = new Map();
  function add(name, expr) {
    const literal =
      expr && ts.isStringLiteralLike(expr) ? expr.text : undefined;
    values.set(name, { literal, text: expr?.getText(source) });
  }
  for (const prop of opening.attributes.properties) {
    if (ts.isJsxAttribute(prop)) {
      const value = prop.initializer;
      add(
        prop.name.getText(source),
        value && ts.isJsxExpression(value) ? value.expression : value,
      );
    } else {
      let value = prop.expression;
      while (ts.isParenthesizedExpression(value)) value = value.expression;
      if (ts.isConditionalExpression(value)) value = value[branch];
      if (
        ts.isBinaryExpression(value) &&
        value.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
      )
        value = value.right;
      if (ts.isObjectLiteralExpression(value)) {
        for (const field of value.properties) {
          if (
            ts.isPropertyAssignment(field) &&
            ts.isStringLiteralLike(field.name)
          )
            add(field.name.text, field.initializer);
        }
      }
    }
  }
  return values;
}

function checkFile(root, file, result) {
  const path = join(root, file);
  const scope = ownerPath.exec(file);
  const moduleApp =
    /^libs\/modules\/([^/]+)\/frontend\/component\/src\/lib\/app\/index\.tsx$/.exec(
      file,
    )?.[1];
  const sharedAdmin = sharedAdminView.exec(file)?.[1];
  const savedAdmin = sharedAdmin === "form" || sharedAdmin === "table-row";
  const studio = file.startsWith("apps/studio/modules/");
  const code = readFileSync(path, "utf8");
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const admin = new Set();
  const view = scope && /\/(?:Client)?Component\.tsx$/.test(file);
  const contract = join(dirname(path), "interface.ts");
  const types =
    view && existsSync(contract) ? readFileSync(contract, "utf8") : "";
  const recordView =
    /shared-frontend-components\/singlepage\/(?:subject-)?default\/interface/.test(
      types,
    ) && /interface IComponentPropsExtended\s+extends\s+\w+</.test(types);
  const expected = scope && {
    module: scope[1],
    kind: scope[2] === "models" ? "model" : "relation",
    name: scope[3],
  };

  function report(node, message) {
    const { line } = source.getLineAndCharacterOfPosition(
      node.getStart(source),
    );
    result.violations.push({ file, line: line + 1, message });
  }

  function checkOpening(node) {
    const tag = node.tagName.getText(source);
    const props = attributes(node, source);
    const has = (key) => props.has(key);
    const literal = (key) => props.get(key)?.literal;
    if (
      moduleApp &&
      literal("data-module") &&
      literal("data-module") !== moduleApp
    )
      report(node, `expected data-module="${moduleApp}"`);
    const blank = (key) => {
      const field = props.get(key);
      return (
        !field?.text ||
        field.literal?.trim() === "" ||
        /^(undefined|null|false)$/.test(field.text)
      );
    };
    const inheritedRow =
      /\/table-row\/(?:Client)?Component\.tsx$/.test(file) &&
      !has("module") &&
      !has("name") &&
      node.attributes.properties.some(ts.isJsxSpreadAttribute);
    if (expected && (admin.has(tag) || tag === "AdminTableRow")) {
      result.admin++;
      if (
        !inheritedRow &&
        (literal("module") !== expected.module ||
          literal("name") !== expected.name)
      )
        report(
          node,
          `expected module="${expected.module}" name="${expected.name}"`,
        );
      if (
        admin.has(tag) &&
        (literal("type") === "relation") !== (expected.kind === "relation")
      )
        report(node, `expected type="${expected.kind}"`);
    }

    const previewRecord =
      studio &&
      ((file.endsWith("/admin-v2-card/Component.tsx") && tag === "article") ||
        (file.endsWith("/admin-v2-table/Component.tsx") &&
          tag === "tr" &&
          ts.findAncestor(
            node,
            (ancestor) =>
              ts.isFunctionExpression(ancestor) &&
              ancestor.name?.text === "Row",
          )));
    const marked =
      previewRecord ||
      has("data-model") ||
      has("data-relation") ||
      (sharedAdmin && has("data-module")) ||
      has("data-id");
    if (!marked) {
      // A delegated component owns its own DOM. Check explicit native returns
      // from the loaded view, not each child, fragment, reader or fallback.
      let element = ts.isJsxOpeningElement(node) ? node.parent : node;
      while (ts.isParenthesizedExpression(element.parent))
        element = element.parent;
      const statement = element.parent;
      if (
        recordView &&
        /^[a-z]/.test(tag) &&
        ts.isReturnStatement(statement) &&
        ts.isBlock(statement.parent) &&
        (ts.isFunctionDeclaration(statement.parent.parent) ||
          ts.isFunctionExpression(statement.parent.parent)) &&
        statement.parent.statements.at(-1) === statement &&
        statement.parent.parent.parameters[0]?.type
          ?.getText(source)
          .includes("IComponentPropsExtended")
      )
        report(node, "saved-record view returns an unmarked DOM root");
      return;
    }
    result.elements++;
    if (has("data-model") === has("data-relation")) {
      report(node, "set exactly one of data-model or data-relation");
      return;
    }
    const kind = has("data-model") ? "model" : "relation";
    const name = "data-" + kind;
    if (sharedAdmin) {
      // Both Admin versions choose the attribute name in a conditional spread.
      const alternate = attributes(node, source, "whenFalse");
      const opposite = kind === "model" ? "data-relation" : "data-model";
      if (
        alternate.has(name) ||
        alternate.get(opposite)?.text !== props.get(name)?.text
      )
        report(
          node,
          "bind the same name as a relation or a model according to the record type",
        );
    }
    const required = ["data-module", name, "data-variant"];
    if (
      (!studio && !sharedAdmin) ||
      savedAdmin ||
      previewRecord ||
      has("data-id")
    )
      required.push("data-id");
    for (const key of required) {
      if (blank(key)) report(node, `missing or empty ${key}`);
    }

    const id = props.get("data-id")?.text;
    if (id && /^(?:index|i|(?:props\.)?data\??\.slug)$/.test(id))
      report(node, "use the record ID instead of a list index or slug");
    if (
      recordView &&
      /^(?:props\.)?data\??\.variant$/.test(props.get("data-variant")?.text)
    )
      report(
        node,
        "forward the selected variant rather than the stored default",
      );
    if (!studio && literal("data-id"))
      report(node, "use the rendered record ID instead of a fixed literal");
    if (id && /(?:\|\||\?\?)\s*["']{2}$/.test(id))
      report(
        node,
        "omit an unavailable ID instead of emitting an empty data-id",
      );
    if (kind === "relation" && /^(?:props\.)?data\??\.\w+Id$/.test(id))
      report(
        node,
        "relation data-id must identify the association, not its endpoint",
      );
    if (!expected) return;
    if (
      literal("data-module") &&
      literal(name) &&
      !existsSync(
        join(
          root,
          "libs/modules",
          literal("data-module"),
          kind + "s",
          literal(name),
        ),
      )
    )
      report(
        node,
        `unknown ${kind} ${literal("data-module")}/${literal(name)}`,
      );
    if (
      view &&
      /^(?:props\.)?data\??\.id$/.test(id) &&
      ((literal("data-module") && literal("data-module") !== expected.module) ||
        (literal(name) && literal(name) !== expected.name) ||
        kind !== expected.kind)
    )
      report(
        node,
        `verify owner of ${id}, expected ${expected.module}/${expected.kind}/${expected.name}`,
      );
  }

  function visit(node) {
    if (
      ts.isImportDeclaration(node) &&
      adminView.test(node.moduleSpecifier.text)
    ) {
      const names = node.importClause?.namedBindings;
      if (names && ts.isNamedImports(names)) {
        for (const binding of names.elements)
          if ((binding.propertyName ?? binding.name).text === "Component")
            admin.add(binding.name.text);
      }
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))
      checkOpening(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
}

export function checkRecordAttributes(root, files) {
  const paths =
    files ??
    execFileSync(
      "git",
      [
        "ls-files",
        "-co",
        "--exclude-standard",
        "-z",
        "--",
        "libs/modules",
        "libs/shared/frontend/components",
        "apps/host",
        "apps/studio/modules",
      ],
      { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    ).split("\0");
  const result = { files: 0, elements: 0, admin: 0, violations: [] };
  for (const file of new Set(paths)) {
    if (
      !/\.tsx$/.test(file) ||
      /\.(?:spec|test|stories)\.tsx$/.test(file) ||
      (file.startsWith("libs/modules/") &&
        !file.includes("/frontend/component/")) ||
      !existsSync(join(root, file))
    )
      continue;
    result.files++;
    checkFile(root, file, result);
  }
  return result;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const result = checkRecordAttributes(root);
  for (const { file, line, message } of result.violations)
    console.error(`${file}:${line}: ${message}`);
  console.log(
    `Record attributes: ${result.files} files, ${result.elements} marked elements, ${result.admin} admin bindings, ${result.violations.length} violations.`,
  );
  if (result.violations.length) process.exitCode = 1;
}
