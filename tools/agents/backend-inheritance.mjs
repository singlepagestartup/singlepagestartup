import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const blogArticleController = "blog/models/article";

function directories(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(directory, entry.name));
}

function source(file) {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
}

function target(root, file, statement) {
  const specifier = statement.moduleSpecifier;
  if (!specifier || !ts.isStringLiteral(specifier)) return undefined;
  const name = specifier.text;
  const path = name.startsWith(".")
    ? resolve(dirname(file), name)
    : name.startsWith("@sps/")
      ? resolve(root, "libs/modules", name.slice("@sps/".length))
      : undefined;
  return path?.replace(/(?:\/index)?\.ts$/, "").replace(/\/index$/, "");
}

function imports(statement, name) {
  if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly)
    return [];
  const bindings = statement.importClause?.namedBindings;
  return bindings && ts.isNamedImports(bindings)
    ? bindings.elements
        .filter(
          (entry) =>
            !entry.isTypeOnly &&
            (entry.propertyName ?? entry.name).text === name,
        )
        .map((entry) => entry.name.text)
    : [];
}

function namedExport(statement, name) {
  if (
    !ts.isExportDeclaration(statement) ||
    statement.isTypeOnly ||
    !statement.exportClause ||
    !ts.isNamedExports(statement.exportClause)
  )
    return undefined;
  return statement.exportClause.elements.find(
    (entry) => !entry.isTypeOnly && entry.name.text === name,
  );
}

function runtimeDependency(statement) {
  if (ts.isImportDeclaration(statement)) {
    const clause = statement.importClause;
    if (!clause) return true;
    if (clause.isTypeOnly) return false;
    if (clause.name) return true;
    const bindings = clause.namedBindings;
    return (
      !bindings ||
      !ts.isNamedImports(bindings) ||
      !bindings.elements.length ||
      bindings.elements.some((entry) => !entry.isTypeOnly)
    );
  }
  if (ts.isExportDeclaration(statement)) {
    if (statement.isTypeOnly) return false;
    const clause = statement.exportClause;
    return (
      !clause ||
      !ts.isNamedExports(clause) ||
      !clause.elements.length ||
      clause.elements.some((entry) => !entry.isTypeOnly)
    );
  }
  return false;
}

function localAliases(statements, name) {
  const aliases = new Set();
  for (const statement of statements) {
    if (ts.isExportDeclaration(statement) && !statement.moduleSpecifier) {
      const entry = namedExport(statement, name);
      if (entry) aliases.add((entry.propertyName ?? entry.name).text);
    }
  }
  return aliases;
}

function exported(statement) {
  return (
    statement.modifiers?.some(
      ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
    ) &&
    !statement.modifiers?.some(
      ({ kind }) => kind === ts.SyntaxKind.DefaultKeyword,
    )
  );
}

function exportedClasses(statements, name) {
  const aliases = localAliases(statements, name);
  return statements.filter(
    (statement) =>
      ts.isClassDeclaration(statement) &&
      statement.name &&
      (aliases.has(statement.name.text) ||
        (statement.name.text === name && exported(statement))),
  );
}

function moduleFile(root, file, statement) {
  const dependency = target(root, file, statement);
  return (
    dependency &&
    [dependency + ".ts", join(dependency, "index.ts")].find(existsSync)
  );
}

function exportsValue(
  root,
  file,
  name,
  requireClass = false,
  visited = new Set(),
) {
  const key = `${file}:${name}`;
  if (visited.has(key)) return false;
  visited.add(key);
  const statements = source(file).statements;
  if (exportedClasses(statements, name).length) return true;
  const aliases = localAliases(statements, name);
  if (
    !requireClass &&
    statements.some((statement) => {
      const names = ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.map(({ name }) => name)
        : ts.isFunctionDeclaration(statement) ||
            ts.isEnumDeclaration(statement) ||
            ts.isModuleDeclaration(statement)
          ? [statement.name]
          : [];
      return names.some(
        (binding) =>
          binding &&
          ts.isIdentifier(binding) &&
          (aliases.has(binding.text) ||
            (binding.text === name && exported(statement))),
      );
    })
  )
    return true;
  return statements.some((statement) => {
    if (
      ts.isExportDeclaration(statement) &&
      runtimeDependency(statement) &&
      statement.moduleSpecifier
    ) {
      const entry = namedExport(statement, name);
      if (statement.exportClause && !entry) return false;
      const from = moduleFile(root, file, statement);
      return from
        ? exportsValue(
            root,
            from,
            entry?.propertyName?.text ?? name,
            requireClass,
            visited,
          )
        : // TypeScript resolves an explicit value re-export from an external package.
          Boolean(entry && target(root, file, statement) === undefined);
    }
    if (ts.isImportDeclaration(statement) && runtimeDependency(statement)) {
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) return false;
      const entry = bindings.elements.find(
        (specifier) =>
          !specifier.isTypeOnly && aliases.has(specifier.name.text),
      );
      if (!entry) return false;
      const from = moduleFile(root, file, statement);
      return from
        ? exportsValue(
            root,
            from,
            (entry.propertyName ?? entry.name).text,
            requireClass,
            visited,
          )
        : target(root, file, statement) === undefined;
    }
    return false;
  });
}

function exportsStartup(root, file, startup, name) {
  const statements = source(file).statements;
  const named = statements.filter((statement) => namedExport(statement, name));
  if (named.length) {
    return (
      named.length === 1 &&
      target(root, file, named[0]) === startup &&
      (namedExport(named[0], name)?.propertyName?.text ?? name) === name
    );
  }
  if (exportedClasses(statements, name).length) return false;
  const sources = statements.filter((statement) => {
    if (
      !ts.isExportDeclaration(statement) ||
      statement.isTypeOnly ||
      statement.exportClause
    )
      return false;
    const from = moduleFile(root, file, statement);
    return from && exportsValue(root, from, name);
  });
  return sources.length === 1 && target(root, file, sources[0]) === startup;
}

export function checkBackendInheritance(root = process.cwd()) {
  root = resolve(root);
  const violations = [];
  const exceptions = [];
  let checked = 0;
  const report = (file, message) =>
    violations.push({ file: relative(root, file), message });
  for (const module of directories(join(root, "libs/modules"))) {
    for (const kind of ["models", "relations"]) {
      for (const entity of directories(join(module, kind))) {
        const lib = join(entity, "backend/app/api/src/lib");
        const bootstrap = join(lib, "bootstrap.ts");
        if (!existsSync(bootstrap)) continue;
        checked += 1;
        const boot = source(bootstrap);
        for (const [part, symbol] of [
          ["controller", "Controller"],
          ["service", "Service"],
        ]) {
          const directory = join(lib, part);
          const publicIndex = join(directory, "index.ts");
          const singlepage = join(directory, "singlepage");
          const startup = join(directory, "startup");
          const baseIndex = join(singlepage, "index.ts");
          const startupIndex = join(startup, "index.ts");
          const flat = directory + ".ts";

          if (
            part === "controller" &&
            relative(join(root, "libs/modules"), entity) ===
              blogArticleController &&
            existsSync(publicIndex) &&
            !existsSync(singlepage) &&
            !existsSync(startup) &&
            !existsSync(flat)
          ) {
            exceptions.push({ file: relative(root, publicIndex), issue: 364 });
            continue;
          }

          if (existsSync(flat)) {
            report(
              flat,
              "Move the root implementation into the Singlepage layer.",
            );
          }
          for (const file of [publicIndex, baseIndex, startupIndex]) {
            if (!existsSync(file))
              report(file, "Missing inheritance entrypoint.");
          }
          if (existsSync(publicIndex)) {
            if (!exportsStartup(root, publicIndex, startup, symbol)) {
              report(publicIndex, `Export ${symbol} from the Startup layer.`);
            }
          }
          const publicImports = boot.statements.filter(
            (statement) =>
              imports(statement, symbol).length &&
              target(root, bootstrap, statement) === directory,
          );
          if (publicImports.length !== 1) {
            report(
              bootstrap,
              `Import ${symbol} through the owning public entrypoint.`,
            );
          }
          for (const statement of boot.statements) {
            const importTarget = target(root, bootstrap, statement);
            if (
              imports(statement, symbol).length &&
              (importTarget === singlepage || importTarget === startup)
            ) {
              report(
                bootstrap,
                `Import ${symbol} from the public entrypoint, not directly from a layer.`,
              );
            }
          }
          for (const file of [baseIndex, startupIndex]) {
            if (!existsSync(file)) continue;
            const statements = source(file).statements;
            for (const statement of statements) {
              if (!runtimeDependency(statement)) continue;
              const dependency = target(root, file, statement);
              if (dependency === directory) {
                report(file, `Cycle through the public ${part} entrypoint.`);
              }
              if (file === baseIndex && dependency === startup) {
                report(file, `Singlepage must not import its Startup ${part}.`);
              }
            }
            if (file === baseIndex) {
              if (!exportsValue(root, file, symbol, true)) {
                report(file, `Export the Singlepage ${symbol} class.`);
              }
              continue;
            }
            const parents = statements.flatMap((statement) =>
              target(root, file, statement) === singlepage
                ? imports(statement, symbol)
                : [],
            );
            const derived = exportedClasses(statements, symbol).some(
              (statement) =>
                statement.heritageClauses?.some(
                  (clause) =>
                    clause.token === ts.SyntaxKind.ExtendsKeyword &&
                    clause.types.some(
                      ({ expression }) =>
                        ts.isIdentifier(expression) &&
                        parents.includes(expression.text),
                    ),
                ),
            );
            if (!derived)
              report(file, `${symbol} must extend the Singlepage class.`);
          }
        }
      }
    }
  }
  return { checked, violations, exceptions };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const result = checkBackendInheritance();
  console.log(
    `Backend inheritance: ${result.checked} active entities checked.`,
  );
  for (const exception of result.exceptions) {
    console.log(`  Pending #${exception.issue}: ${exception.file}`);
  }
  for (const { file, message } of result.violations) {
    console.error(`  ${file}: ${message}`);
  }
  process.exitCode = result.violations.length ? 1 : 0;
}
