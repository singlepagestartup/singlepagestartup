import { basename } from "node:path";
import ts from "typescript";

// The registry and the RSC client references are independent ways into an
// admin view. Keep the public registry synchronous and split both edges.
// A separate chunk per import would also fragment the shared guest bundles.
function lazyComponent(request) {
  return `__spsAdminLazy(() => import(/* webpackChunkName: "sps-admin" */ ${JSON.stringify(request)}).then(({ Component }) => ({ default: Component })))`;
}

const lazyImport = 'import { lazy as __spsAdminLazy } from "react";';

function registry(source, file) {
  let result = "";
  let offset = 0;
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const clause = statement.importClause;
    const bindings = clause?.namedBindings;
    const request = statement.moduleSpecifier.text;
    if (
      clause?.isTypeOnly ||
      clause?.name ||
      !bindings ||
      !ts.isNamedImports(bindings) ||
      bindings.elements.length !== 1 ||
      !/^\.\/admin(?:-v2)?\/[\w/-]+$/.test(request)
    )
      continue;
    const [item] = bindings.elements;
    if (item.isTypeOnly || item.propertyName?.text !== "Component") continue;
    result += source.slice(offset, statement.getStart(file));
    if (!offset) result += lazyImport + "\n";
    result += `const ${item.name.text} = ${lazyComponent(request)};`;
    offset = statement.end;
  }
  return result + source.slice(offset);
}

function clientOnly(file) {
  const [directive] = file.statements;
  if (
    !directive ||
    !ts.isExpressionStatement(directive) ||
    !ts.isStringLiteral(directive.expression) ||
    directive.expression.text !== "use client"
  )
    return false;
  const exports = file.statements.filter(
    (statement) =>
      ts.isExportAssignment(statement) ||
      ts.isExportDeclaration(statement) ||
      statement.modifiers?.some(
        ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
      ),
  );
  // Some readers also publish hooks or helpers. Keep those modules intact.
  if (exports.length !== 1) return false;
  const [component] = exports;
  if (ts.isFunctionDeclaration(component)) {
    return (
      component.name?.text === "Component" &&
      !component.modifiers?.some(
        ({ kind }) => kind === ts.SyntaxKind.DefaultKeyword,
      )
    );
  }
  if (!ts.isVariableStatement(component)) return false;
  const { flags, declarations } = component.declarationList;
  return (
    Boolean(flags & ts.NodeFlags.Const) &&
    declarations.length === 1 &&
    ts.isIdentifier(declarations[0].name) &&
    declarations[0].name.text === "Component"
  );
}

export default function hostAdminLoader(source) {
  if (this.resourceQuery || source.includes("__spsAdminLazy")) return source;
  const file = ts.createSourceFile(
    this.resourcePath,
    source,
    ts.ScriptTarget.Latest,
  );
  if (basename(this.resourcePath) === "variants.ts")
    return registry(source, file);
  if (!clientOnly(file)) return source;

  // The queried request compiles the original client with its own relative
  // imports. Only this small boundary appears in the initial RSC entry.
  const request = "./" + basename(this.resourcePath) + "?spsAdmin";
  // A variant can re-export the client directly. React DOM rejects a lazy
  // import that resolves to another lazy component, so export a function.
  return `"use client";
${lazyImport}
import { createElement } from "react";
const Deferred = ${lazyComponent(request)};
export function Component(props) {
  return createElement(Deferred, props);
}
`;
}
