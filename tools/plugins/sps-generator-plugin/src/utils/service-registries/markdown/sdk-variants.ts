import { posix } from "node:path";
import ts from "typescript";

type Value = string | string[];
const unresolved = Symbol("unresolved");
type Resolution = Value | typeof unresolved | undefined;

interface ISdkVariantKeys {
  singlepage: readonly string[];
  startup: readonly string[];
  layered: boolean;
}

function hasBinding(name: ts.BindingName, binding: string): boolean {
  if (ts.isIdentifier(name)) return name.text === binding;
  return name.elements.some(
    (element) =>
      ts.isBindingElement(element) && hasBinding(element.name, binding),
  );
}

function localBinding(
  file: ts.SourceFile,
  name: string,
  exported: boolean,
): ts.VariableDeclaration | typeof unresolved | undefined {
  for (const statement of file.statements) {
    if (
      exported &&
      !(
        ts.canHaveModifiers(statement) &&
        ts
          .getModifiers(statement)
          ?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)
      )
    ) {
      continue;
    }
    if (ts.isVariableStatement(statement)) {
      const declaration = statement.declarationList.declarations.find(
        ({ name: binding }) => hasBinding(binding, name),
      );
      if (declaration) {
        return (statement.declarationList.flags & ts.NodeFlags.Const) !== 0 &&
          ts.isIdentifier(declaration.name)
          ? declaration
          : unresolved;
      }
    } else if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isEnumDeclaration(statement) ||
        ts.isModuleDeclaration(statement)) &&
      statement.name?.text === name
    ) {
      return unresolved;
    }
  }
  return undefined;
}

export function sdkVariantKeys(
  read: (path: string) => string | null | undefined,
  path: string,
): ISdkVariantKeys {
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
    const candidates = root.endsWith(".ts")
      ? [root]
      : [`${root}.ts`, `${root}/index.ts`];
    return candidates.map(fileAt).find(Boolean);
  }

  function reference(
    file: ts.SourceFile,
    name: string,
    exported: boolean,
  ): Resolution {
    const key = `${file.fileName}:${name}:${exported}`;
    if (resolving.has(key)) return unresolved;
    resolving.add(key);
    try {
      const declaration = localBinding(file, name, exported);
      if (declaration === unresolved) return unresolved;
      if (declaration) return evaluate(file, declaration.initializer);

      const starExports: ts.ExportDeclaration[] = [];
      for (const statement of file.statements) {
        if (
          exported &&
          ts.isExportDeclaration(statement) &&
          !statement.isTypeOnly
        ) {
          const clause = statement.exportClause;
          if (!clause) {
            starExports.push(statement);
          } else if (ts.isNamedExports(clause)) {
            const entry = clause.elements.find(
              (item) => !item.isTypeOnly && item.name.text === name,
            );
            if (entry) {
              const localName = (entry.propertyName ?? entry.name).text;
              if (!statement.moduleSpecifier) {
                return reference(file, localName, false) ?? unresolved;
              }
              const target = ts.isStringLiteral(statement.moduleSpecifier)
                ? moduleFile(file.fileName, statement.moduleSpecifier.text)
                : undefined;
              return target
                ? (reference(target, localName, true) ?? unresolved)
                : unresolved;
            }
          } else if (clause.name.text === name) {
            return unresolved;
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
            if (entry) {
              const target = moduleFile(
                file.fileName,
                statement.moduleSpecifier.text,
              );
              return target
                ? (reference(
                    target,
                    (entry.propertyName ?? entry.name).text,
                    true,
                  ) ?? unresolved)
                : unresolved;
            }
          }
        }
      }
      let value: Resolution;
      for (const statement of starExports) {
        const target =
          statement.moduleSpecifier &&
          ts.isStringLiteral(statement.moduleSpecifier)
            ? moduleFile(file.fileName, statement.moduleSpecifier.text)
            : undefined;
        if (!target) return unresolved;
        const result = reference(target, name, true);
        if (result === undefined) continue;
        if (value !== undefined || result === unresolved) return unresolved;
        value = result;
      }
      return value;
    } finally {
      resolving.delete(key);
    }
  }

  function evaluate(
    file: ts.SourceFile,
    expression: ts.Expression | undefined,
  ): Resolution {
    if (!expression) return unresolved;
    if (
      ts.isAsExpression(expression) ||
      ts.isSatisfiesExpression(expression) ||
      ts.isParenthesizedExpression(expression)
    ) {
      return evaluate(file, expression.expression);
    }
    if (ts.isStringLiteralLike(expression)) return expression.text;
    if (ts.isIdentifier(expression))
      return reference(file, expression.text, false) ?? unresolved;
    if (ts.isArrayLiteralExpression(expression)) {
      const values: string[] = [];
      for (const element of expression.elements) {
        const spread = ts.isSpreadElement(element);
        const value = evaluate(file, spread ? element.expression : element);
        if (spread && Array.isArray(value)) values.push(...value);
        else if (!spread && typeof value === "string") values.push(value);
        else return unresolved;
      }
      return values;
    }
    return unresolved;
  }

  function staticKeys(filePath: string, required = false) {
    const source = fileAt(filePath);
    const keys = source && reference(source, "variants", true);
    if (keys === undefined && !required) return [];
    if (!Array.isArray(keys)) {
      throw new Error(
        `The saved variant keys in ${filePath} must resolve to a static array of strings.`,
      );
    }
    return keys;
  }

  const variants = `${posix.dirname(path)}/variants`;
  const base = `${variants}/singlepage.ts`;
  const layered = Boolean(fileAt(base) || fileAt(`${variants}/startup.ts`));
  const effective = staticKeys(path, layered);
  if (!layered) return { singlepage: effective, startup: [], layered };
  const singlepage = staticKeys(base, true);
  const baseKeys = new Set(singlepage);
  return {
    singlepage,
    startup: effective.filter((variant) => !baseKeys.has(variant)),
    layered,
  };
}
