import { posix } from "node:path";
import ts from "typescript";

type Value = string | string[];

function constBinding(file: ts.SourceFile, name: string, exported: boolean) {
  for (const statement of file.statements) {
    if (
      ts.isVariableStatement(statement) &&
      (statement.declarationList.flags & ts.NodeFlags.Const) !== 0 &&
      (!exported ||
        statement.modifiers?.some(
          ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
        ))
    ) {
      const declaration = statement.declarationList.declarations.find(
        ({ name: binding }) =>
          ts.isIdentifier(binding) && binding.text === name,
      );
      if (declaration) return declaration;
    }
  }
  return undefined;
}

export function sdkVariantKeys(
  read: (path: string) => string | null | undefined,
  path: string,
) {
  const parsed = new Map<string, ts.SourceFile | undefined>();
  const resolving = new Set<string>();

  function fileAt(filePath: string) {
    if (!parsed.has(filePath)) {
      const source = read(filePath);
      parsed.set(
        filePath,
        source == null
          ? undefined
          : ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest),
      );
    }
    return parsed.get(filePath);
  }

  function moduleFile(from: string, specifier: string) {
    const root = specifier.startsWith(".")
      ? posix.normalize(posix.join(posix.dirname(from), specifier))
      : specifier.startsWith("@sps/")
        ? `libs/modules/${specifier.slice("@sps/".length)}`
        : "";
    if (!root.startsWith("libs/modules/") || posix.normalize(root) !== root) {
      return undefined;
    }
    return [`${root}.ts`, `${root}/index.ts`].map(fileAt).find(Boolean);
  }

  function reference(
    file: ts.SourceFile,
    name: string,
    exported: boolean,
  ): Value | undefined {
    const key = `${file.fileName}:${name}:${exported}`;
    if (resolving.has(key)) return undefined;
    resolving.add(key);
    try {
      const declaration = constBinding(file, name, exported);
      if (declaration) return evaluate(file, declaration.initializer);
      for (const statement of file.statements) {
        if (
          exported &&
          ts.isExportDeclaration(statement) &&
          !statement.isTypeOnly
        ) {
          const target =
            statement.moduleSpecifier &&
            ts.isStringLiteral(statement.moduleSpecifier)
              ? moduleFile(file.fileName, statement.moduleSpecifier.text)
              : undefined;
          if (!statement.exportClause && target) {
            const value = reference(target, name, true);
            if (value !== undefined) return value;
          } else if (
            statement.exportClause &&
            ts.isNamedExports(statement.exportClause)
          ) {
            const entry = statement.exportClause.elements.find(
              (item) => !item.isTypeOnly && item.name.text === name,
            );
            if (entry && (target || !statement.moduleSpecifier)) {
              return reference(
                target ?? file,
                (entry.propertyName ?? entry.name).text,
                !!target,
              );
            }
          }
        } else if (
          !exported &&
          ts.isImportDeclaration(statement) &&
          ts.isStringLiteral(statement.moduleSpecifier)
        ) {
          const bindings = statement.importClause?.namedBindings;
          if (
            bindings &&
            ts.isNamedImports(bindings) &&
            !statement.importClause?.isTypeOnly
          ) {
            const entry = bindings.elements.find(
              (item) => !item.isTypeOnly && item.name.text === name,
            );
            const target =
              entry &&
              moduleFile(file.fileName, statement.moduleSpecifier.text);
            if (entry && target) {
              return reference(
                target,
                (entry.propertyName ?? entry.name).text,
                true,
              );
            }
          }
        }
      }
      return undefined;
    } finally {
      resolving.delete(key);
    }
  }

  function evaluate(
    file: ts.SourceFile,
    expression: ts.Expression | undefined,
  ): Value | undefined {
    if (!expression) return undefined;
    if (
      ts.isAsExpression(expression) ||
      ts.isSatisfiesExpression(expression) ||
      ts.isParenthesizedExpression(expression)
    ) {
      return evaluate(file, expression.expression);
    }
    if (ts.isStringLiteralLike(expression)) return expression.text;
    if (ts.isIdentifier(expression))
      return reference(file, expression.text, false);
    if (ts.isArrayLiteralExpression(expression)) {
      const values: string[] = [];
      for (const element of expression.elements) {
        const spread = ts.isSpreadElement(element);
        const value = evaluate(file, spread ? element.expression : element);
        if (spread && Array.isArray(value)) values.push(...value);
        else if (!spread && typeof value === "string") values.push(value);
        else return undefined;
      }
      return values;
    }
    return undefined;
  }

  const source = fileAt(path);
  if (!source) return [];
  const declaration = constBinding(source, "variants", true);
  if (!declaration) return [];
  const keys = evaluate(source, declaration.initializer);
  if (!Array.isArray(keys)) {
    throw new Error(
      `The saved variant keys in ${path} must resolve to a static array of strings.`,
    );
  }
  return keys;
}
