import { names, type Tree } from "@nx/devkit";
import ts from "typescript";

type Export = "render" | "policy";
type Renderer = "renderMarkdownDefault" | "renderMarkdownHidden";

const rendererExport = 'export { render } from "./Markdown";\n';

export function variantExports(tree: Tree, path: string, name: Export) {
  const text = tree.read(path, "utf8");
  if (text === null) {
    return false;
  }
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
  return file.statements.some((statement) => {
    if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;
      return (
        !statement.isTypeOnly &&
        clause &&
        ts.isNamedExports(clause) &&
        clause.elements.some(
          (entry) => !entry.isTypeOnly && entry.name.text === name,
        )
      );
    }
    if (ts.isVariableStatement(statement)) {
      return (
        statement.modifiers?.some(
          ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
        ) &&
        statement.declarationList.declarations.some(
          ({ name: binding }) =>
            ts.isIdentifier(binding) && binding.text === name,
        )
      );
    }
    return (
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === name &&
      statement.modifiers?.some(
        ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
      )
    );
  });
}

export function scaffoldMarkdownVariant(
  tree: Tree,
  layer: string,
  variant: string,
  renderer: Renderer,
  inheritedPolicy?: string,
) {
  const directory = `${layer}/${variant}`;
  const index = `${directory}/index.ts`;
  const markdown = `${directory}/Markdown.ts`;
  const previous = tree.read(index, "utf8");
  const policyExport = inheritedPolicy
    ? `export { policy } from "${inheritedPolicy}";\n`
    : "";
  if (previous === null && !policyExport) {
    const registry = `${layer}/variants.ts`;
    const source = tree.read(registry, "utf8") ?? "";
    const file = ts.createSourceFile(registry, source, ts.ScriptTarget.Latest);
    const requiresPolicy = file.statements
      .filter(ts.isImportDeclaration)
      .some(({ moduleSpecifier, importClause }) => {
        const bindings = importClause?.namedBindings;
        return (
          ts.isStringLiteral(moduleSpecifier) &&
          moduleSpecifier.text === `./${variant}` &&
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.some(({ propertyName, name }) =>
            ["policy", "nodePolicy"].includes((propertyName ?? name).text),
          )
        );
      });
    if (requiresPolicy) {
      throw new Error(
        `Restore the exported Markdown policy in ${index} before regenerating its renderer.`,
      );
    }
  }
  if (previous === null || (previous === rendererExport && policyExport)) {
    tree.write(index, rendererExport + policyExport);
  } else if (policyExport && !previous.includes(policyExport.trim())) {
    throw new Error(
      `Cannot replace the existing entrypoint policy in ${index}.`,
    );
  } else if (!variantExports(tree, index, "render")) {
    throw new Error(`Export the Markdown renderer as render in ${index}.`);
  }
  if (!tree.isFile(markdown)) {
    tree.write(
      markdown,
      `export { ${renderer} as render } from "@sps/shared-frontend-api";\n`,
    );
  }
}

function unwrap(expression: ts.Expression | undefined) {
  while (
    expression &&
    (ts.isSatisfiesExpression(expression) ||
      ts.isAsExpression(expression) ||
      ts.isParenthesizedExpression(expression))
  ) {
    expression = expression.expression;
  }
  return expression;
}

function objectExpression(expression: ts.Expression | undefined) {
  const value = unwrap(expression);
  return value && ts.isObjectLiteralExpression(value) ? value : undefined;
}

function propertyName(name: ts.PropertyName | undefined) {
  if (
    name &&
    ts.isComputedPropertyName(name) &&
    ts.isStringLiteralLike(name.expression)
  ) {
    return name.expression.text;
  }
  return name && (ts.isIdentifier(name) || ts.isStringLiteral(name))
    ? name.text
    : undefined;
}

function appendProperty(
  text: string,
  file: ts.SourceFile,
  object: ts.ObjectLiteralExpression,
  member: string,
) {
  const { end, hasTrailingComma, length } = object.properties;
  const start = object.getStart(file);
  const line = text.lastIndexOf("\n", start - 1) + 1;
  const indent = text.slice(line, start).match(/^\s*/)?.[0] ?? "";
  const details = text.slice(end, object.end - 1);
  const comma = length > 0 && !hasTrailingComma ? "," : "";
  const close = details.includes("\n") ? "" : `\n${indent}`;
  return `${text.slice(0, end)}${comma}\n${indent}  ${member},${close}${text.slice(end)}`;
}

function contentObject(file: ts.SourceFile) {
  for (const statement of file.statements) {
    if (ts.isVariableStatement(statement)) {
      const content = statement.declarationList.declarations.find(
        ({ name }) => ts.isIdentifier(name) && name.text === "content",
      );
      if (content) {
        return objectExpression(content.initializer);
      }
    }
  }
  return undefined;
}

export function registerMarkdownVariant(
  tree: Tree,
  layer: string,
  variant: string,
  kind: Export,
) {
  const path = `${layer}/variants.ts`;
  const source = tree.read(path, "utf8");
  if (source === null) {
    throw new Error(`Cannot find the Markdown registry in ${path}.`);
  }
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  const content = contentObject(file);
  if (!content) {
    throw new Error(
      `Export a content object to register Markdown variants in ${path}.`,
    );
  }
  const key = kind === "render" ? "renderers" : "variants";
  const property = content.properties.find(
    ({ name }) => propertyName(name) === key,
  );
  if (property && !ts.isPropertyAssignment(property)) {
    throw new Error(
      `Use a ${key} property assignment to register ${variant} in ${path}.`,
    );
  }
  const map = objectExpression(property?.initializer);
  const registered = map?.properties.find(
    ({ name }) => propertyName(name) === variant,
  );
  const imports = file.statements.filter(ts.isImportDeclaration);
  const from = `./${variant}`;
  const imported = imports
    .filter(
      ({ moduleSpecifier }) =>
        ts.isStringLiteral(moduleSpecifier) && moduleSpecifier.text === from,
    )
    .flatMap(({ importClause }) => {
      const bindings = importClause?.namedBindings;
      return bindings &&
        ts.isNamedImports(bindings) &&
        !importClause?.isTypeOnly
        ? Array.from(bindings.elements)
        : [];
    })
    .find(
      (entry) =>
        !entry.isTypeOnly && (entry.propertyName ?? entry.name).text === kind,
    );
  if (registered) {
    if (
      imported &&
      ts.isPropertyAssignment(registered) &&
      ts.isIdentifier(registered.initializer) &&
      registered.initializer.text === imported.name.text
    ) {
      return;
    }
    throw new Error(
      `Cannot replace the existing ${key} entry for ${variant} in ${path}.`,
    );
  }

  const alias = imported?.name.text ?? `${kind}${names(variant).className}`;
  if (!imported && new RegExp(`\\b${alias}\\b`).test(source)) {
    throw new Error(`The name ${alias} is already in use in ${path}.`);
  }
  const member = `${JSON.stringify(variant)}: ${alias}`;
  let updated: string;
  if (map) {
    updated = appendProperty(source, file, map, member);
  } else if (property) {
    if (kind === "render") {
      throw new Error(
        `Use a renderers object literal to register ${variant} in ${path}.`,
      );
    }
    const start = property.initializer.getStart(file);
    const end = property.initializer.end;
    const inherited = source.slice(start, end);
    updated = `${source.slice(0, start)}{\n    ...(${inherited}),\n    ${member},\n  }${source.slice(end)}`;
  } else {
    updated = appendProperty(source, file, content, `${key}: { ${member} }`);
  }
  if (!imported) {
    const at = imports.at(-1)?.end;
    const statement = `import { ${kind} as ${alias} } from "${from}";`;
    updated =
      at === undefined
        ? `${statement}\n${updated}`
        : `${updated.slice(0, at)}\n${statement}${updated.slice(at)}`;
  }
  tree.write(path, updated);
}
