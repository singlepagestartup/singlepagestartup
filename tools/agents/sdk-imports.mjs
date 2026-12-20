import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sourcePattern = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const modulePattern = /^libs\/modules\/([^/]+)\//;
const entityPattern = /^libs\/modules\/([^/]+)\/(models|relations)\/([^/]+)\//;
const sdkPattern =
  /^@sps\/([^/]+)\/(models|relations)\/([^/]+)\/sdk\/(client|server)$/;

function trackedFiles(root) {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }).split("\0");
}

function camelCase(slug) {
  return slug.replace(/-([a-z0-9])/g, (_, letter) => letter.toUpperCase());
}

function capitalize(value) {
  return value[0].toUpperCase() + value.slice(1);
}

function sdkImports(root, filename, content) {
  const source = ts.createSourceFile(filename, content, ts.ScriptTarget.Latest);
  const imports = [];

  function visit(node) {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const specifier = node.moduleSpecifier.text;
      const sdk = specifier.match(sdkPattern);
      const bindings = node.importClause?.namedBindings;
      if (!sdk || !bindings || !ts.isNamedImports(bindings)) return;

      const [, module, kind, slug, runtime] = sdk;
      if (
        !existsSync(
          join(
            root,
            "libs/modules",
            module,
            kind,
            slug,
            "sdk",
            runtime,
            "index.ts",
          ),
        )
      ) {
        return;
      }

      for (const binding of bindings.elements) {
        if ((binding.propertyName ?? binding.name).text !== "api") continue;
        imports.push({
          specifier,
          module,
          kind,
          slug,
          runtime,
          actual: binding.name.text,
          line:
            source.getLineAndCharacterOfPosition(binding.name.getStart(source))
              .line + 1,
        });
      }
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  return imports;
}

function findViolations(root, file, content) {
  const ownerModule = file.match(modulePattern)?.[1];
  const owner = file.match(entityPattern);
  const imports = sdkImports(root, file, content);
  const providers = new Set(imports.map((entry) => entry.specifier));
  const violations = [];

  for (const entry of imports) {
    const { specifier, module, kind, slug, runtime, actual, line } = entry;
    const otherRuntime = runtime === "client" ? "server" : "client";
    const paired = providers.has(
      specifier.replace(/\/(client|server)$/, `/${otherRuntime}`),
    );
    const sameModule = module === ownerModule;
    const entityName = camelCase(slug);
    const name = sameModule
      ? entityName
      : `${camelCase(module)}Module${capitalize(entityName)}`;
    const ownEntity = sameModule && owner?.[2] === kind && owner?.[3] === slug;
    const expected = ownEntity
      ? paired
        ? `${runtime}Api`
        : "api"
      : `${name}${paired ? capitalize(runtime) : ""}Api`;

    if (actual === expected) continue;
    violations.push({ file, line, specifier, actual, expected });
  }

  return violations;
}

/** Check the working versions of tracked source files or an explicit file list. */
export function checkSdkImports(root, files) {
  root = resolve(root);
  const paths = new Set(
    (files ?? trackedFiles(root))
      .filter((file) => sourcePattern.test(file))
      .map((file) => resolve(root, file)),
  );
  const violations = [];
  let checked = 0;

  for (const path of paths) {
    if (!files && !existsSync(path)) continue;
    const file = relative(root, path).replaceAll("\\", "/");
    const content = readFileSync(path, "utf8");
    checked++;
    violations.push(...findViolations(root, file, content));
  }

  return { files: checked, violations };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const files = process.argv.slice(2);
  const result = checkSdkImports(root, files.length ? files : undefined);

  for (const { file, line, actual, expected, specifier } of result.violations) {
    console.error(
      `${file}:${line}: actual ${actual}, expected ${expected} (${specifier})`,
    );
  }
  console.log(
    `SDK imports: ${result.files} source files, ${result.violations.length} violations.`,
  );
  if (result.violations.length) process.exitCode = 1;
}
