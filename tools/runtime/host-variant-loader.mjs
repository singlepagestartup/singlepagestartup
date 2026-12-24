import { basename } from "node:path";
import ts from "typescript";

// The registry and the RSC client references are independent ways into an
// admin view. Keep the public registry synchronous and split both edges.
// A separate chunk per import would also fragment the shared guest bundles.
function lazyComponent(request, group = "admin", exported = "Component") {
  return `__variantLazy(() => import(/* webpackChunkName: ${JSON.stringify(group)} */ ${JSON.stringify(request)}).then((module) => ({ default: module.${exported} })))`;
}

const lazyImport = 'import { lazy as __variantLazy } from "react";';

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

// Singlepage owns the standard client views. The cart counter and the
// session reader run in the public header, so keep those synchronous.
function clientGroup(resourcePath) {
  const path = resourcePath.replaceAll("\\", "/");
  const relative = path.split("/frontend/component/src/lib/singlepage/")[1];
  if (!relative) return;
  if (/^admin(?:-v2)?\//.test(relative)) return "admin";
  if (path.includes("/rbac/models/widget/")) {
    if (relative.startsWith("subject-me-crm-module-")) return "crm";
    return /^subject\/me\/(billing|blog|crm|ecommerce)-module\//.exec(
      relative,
    )?.[1];
  }
  if (!path.includes("/rbac/models/subject/")) return;
  if (relative.startsWith("social-module/profile/chat/")) return "chat";
  if (/^ecommerce-module\/order\/(?:list\/)?checkout-default\//.test(relative))
    return "ecommerce";
}

function clientExport(file, group) {
  const [directive] = file.statements;
  if (
    !directive ||
    !ts.isExpressionStatement(directive) ||
    !ts.isStringLiteral(directive.expression) ||
    directive.expression.text !== "use client"
  )
    return;
  const exports = file.statements.filter(
    (statement) =>
      ts.isExportAssignment(statement) ||
      ts.isExportDeclaration(statement) ||
      statement.modifiers?.some(
        ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
      ),
  );
  // Some readers also publish hooks or helpers. Keep those modules intact.
  if (exports.length !== 1) return;
  const [component] = exports;
  if (ts.isFunctionDeclaration(component)) {
    const name = component.name?.text;
    const isDefault = component.modifiers?.some(
      ({ kind }) => kind === ts.SyntaxKind.DefaultKeyword,
    );
    if (!isDefault && name === "Component") return name;
    if (group === "admin") return;
    if (!isDefault && name === "ClientComponent") return name;
    if (isDefault && (name === "Client" || name === "Component"))
      return "default";
    return;
  }
  if (!ts.isVariableStatement(component) || group !== "admin") return;
  const { flags, declarations } = component.declarationList;
  if (
    flags & ts.NodeFlags.Const &&
    declarations.length === 1 &&
    ts.isIdentifier(declarations[0].name) &&
    declarations[0].name.text === "Component"
  )
    return "Component";
}

export default function hostVariantLoader(source) {
  if (this.resourceQuery || source.includes("__variantLazy")) return source;
  const filename = basename(this.resourcePath);
  const group = clientGroup(this.resourcePath);
  if (!group && filename !== "variants.ts") return source;
  const file = ts.createSourceFile(
    this.resourcePath,
    source,
    ts.ScriptTarget.Latest,
  );
  if (filename === "variants.ts") return registry(source, file);
  const exported = clientExport(file, group);
  if (!exported) return source;
  const declaration =
    exported === "default"
      ? "default function Component"
      : "function " + exported;

  // The queried request compiles the original client with its own relative
  // imports. Only this small boundary appears in the initial RSC entry.
  const request = "./" + filename + "?" + group;
  // A variant can re-export the client directly. React DOM rejects a lazy
  // import that resolves to another lazy component, so export a function.
  return `"use client";
${lazyImport}
import { createElement } from "react";
const Deferred = ${lazyComponent(request, group, exported)};
export ${declaration}(props) {
  return createElement(Deferred, props);
}
`;
}
