import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const entityComponentPattern =
  /^(libs\/modules\/[^/]+\/(models|relations)\/[^/]+\/frontend\/component)(?:\/(.*))?$/;
const sourcePattern = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const testPattern =
  /\.(?:spec|test)\.(?:[cm]?[jt]s|[jt]sx)$|(?:^|\/)(?:__tests__|__mocks__|fixtures|__fixtures__|test-fixtures)\//;

function entityComponent(root, file) {
  return relative(root, file)
    .split(sep)
    .join("/")
    .match(entityComponentPattern);
}

function* files(directory) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") yield* files(path);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

function source(file, text = readFileSync(file, "utf8")) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
}

function dependency(root, file, specifier) {
  if (specifier.startsWith(".")) return resolve(dirname(file), specifier);
  if (specifier.startsWith("@sps/"))
    return resolve(root, "libs/modules", specifier.slice(5));
}

function frameworkSource(root, file) {
  const parts = relative(root, file).split(sep);
  if (parts[0] === "libs") {
    const lib = parts.findIndex(
      (part, index) => part === "lib" && parts[index - 1] === "src",
    );
    if (lib < 0) return undefined;
    const path = parts.slice(lib + 1);
    if (parts[1] === "modules") {
      const areaIndex = ["models", "relations"].includes(parts[3]) ? 5 : 3;
      return { area: parts[areaIndex], path };
    }
    if (
      ["shared", "middlewares"].includes(parts[1]) &&
      !parts.some((part) =>
        ["fixtures", "__fixtures__", "test-fixtures"].includes(part),
      )
    ) {
      return { area: "shared", path };
    }
  }
  if (parts[0] !== "apps") return undefined;
  if (parts[1] === "studio" && parts[2] === "modules") {
    return { area: "frontend", path: parts.slice(5) };
  }
  if (parts[1] === "host" && parts[2] === "app" && parts[3] === "api") {
    const component = parts.indexOf("component", 4);
    if (component >= 0)
      return { area: "frontend", path: parts.slice(component + 1) };
  }
  if (parts.slice(1, 5).join("/") === "telegram/src/lib/service") {
    return { area: "backend", path: parts.slice(5) };
  }
  if (parts[1] === "mcp" && parts[2] === "content-management") {
    return { area: "mcp", path: parts.slice(3) };
  }
}

// A folder named startup can also be the Startup business module in a composition.
// A nested extension layer has a sibling named singlepage. Flat variants and
// fields use the paired startup.ts and singlepage.ts layout.
function startupLayer(file, parts, area) {
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part === "startup.ts") return parts.slice(index);
    if (part !== "startup") continue;
    const layerRoot = resolve(file, ...Array(parts.length - index).fill(".."));
    if (
      area === "shared" ||
      index === 0 ||
      existsSync(join(layerRoot, "singlepage"))
    ) {
      return parts.slice(index + 1);
    }
  }
}

function parentImports(root, file, statements) {
  const result = new Set();
  for (const statement of statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const target = dependency(root, file, statement.moduleSpecifier.text);
    if (!fromSinglepage(target)) continue;
    const clause = statement.importClause;
    if (clause?.name) result.add(clause.name.text);
    const bindings = clause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const binding of bindings.elements) result.add(binding.name.text);
    }
  }
  return result;
}

function fromSinglepage(target) {
  return Boolean(
    target &&
    target
      .split(sep)
      .some((part) => part === "singlepage" || part === "singlepage.ts"),
  );
}

function isIdentifier(node, names) {
  return Boolean(node && ts.isIdentifier(node) && names.has(node.text));
}

function unwrap(node) {
  if (!node) return undefined;
  while (
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

function emptyObject(node) {
  const value = unwrap(node);
  return Boolean(
    value &&
    ts.isObjectLiteralExpression(value) &&
    value.properties.length === 0,
  );
}

function emptyRegistry(node) {
  const value = unwrap(node);
  return (
    value &&
    (emptyObject(value) ||
      (ts.isArrayLiteralExpression(value) && value.elements.length === 0) ||
      (ts.isIdentifier(value) && value.text === "undefined"))
  );
}

function typeOnlyImport(statement) {
  const clause = statement.importClause;
  if (clause?.isTypeOnly) return true;
  const bindings = clause?.namedBindings;
  if (
    !bindings ||
    !ts.isNamedImports(bindings) ||
    !bindings.elements.length ||
    clause.name
  )
    return false;
  return bindings.elements.every((binding) => {
    if (binding.isTypeOnly) return true;
    let used = false;
    let runtime = false;
    function visit(node) {
      if (ts.isImportDeclaration(node)) return;
      if (ts.isIdentifier(node) && node.text === binding.name.text) {
        used = true;
        runtime ||= !ts.isPartOfTypeNode(node);
      }
      ts.forEachChild(node, visit);
    }
    visit(statement.getSourceFile());
    return used && !runtime;
  });
}

function emptyMarkdown(node) {
  const value = unwrap(node);
  if (!value || !ts.isObjectLiteralExpression(value)) return false;
  return value.properties.every(
    (property) =>
      ts.isPropertyAssignment(property) &&
      ts.isIdentifier(property.name) &&
      ["variants", "nodes", "renderers"].includes(property.name.text) &&
      emptyObject(property.initializer),
  );
}

function variantKeys(node) {
  return (
    node &&
    ts.isTypeOperatorNode(node) &&
    node.operator === ts.SyntaxKind.KeyOfKeyword &&
    ts.isTypeQueryNode(node.type) &&
    ts.isIdentifier(node.type.exprName) &&
    node.type.exprName.text === "variants"
  );
}

function emptyVariantProps(node) {
  if (node.kind === ts.SyntaxKind.NeverKeyword) return true;
  // Studio derives props from its registry, so a mapped type over the empty
  // Startup registry is also an empty extension contract.
  return (
    ts.isIndexedAccessTypeNode(node) &&
    variantKeys(node.indexType) &&
    ts.isMappedTypeNode(node.objectType) &&
    variantKeys(node.objectType.typeParameter.constraint)
  );
}

function inheritedValue(node, parents) {
  const value = unwrap(node);
  return (
    isIdentifier(value, parents) ||
    Boolean(
      value &&
      ts.isObjectLiteralExpression(value) &&
      value.properties.length > 0 &&
      value.properties.every(
        (property) =>
          ts.isSpreadAssignment(property) &&
          isIdentifier(property.expression, parents),
      ),
    )
  );
}

function inheritedType(node, parents) {
  return (
    (ts.isTypeReferenceNode(node) && isIdentifier(node.typeName, parents)) ||
    (ts.isTypeLiteralNode(node) && !node.members.length) ||
    (ts.isIntersectionTypeNode(node) &&
      node.types.every((part) => inheritedType(part, parents)))
  );
}

function parameterNames(parameters) {
  if (
    parameters.some(
      (parameter) => parameter.initializer || !ts.isIdentifier(parameter.name),
    )
  ) {
    return undefined;
  }
  return new Set(parameters.map((parameter) => parameter.name.text));
}

function diDecorators(node, allowed) {
  const decorators = ts.canHaveDecorators(node)
    ? ts.getDecorators(node)
    : undefined;
  return (
    !decorators ||
    decorators.every(
      ({ expression }) =>
        ts.isCallExpression(expression) &&
        isIdentifier(expression.expression, allowed) &&
        (expression.expression.text === "inject"
          ? expression.arguments.length === 1 &&
            ts.isPropertyAccessExpression(expression.arguments[0]) &&
            isIdentifier(expression.arguments[0].expression, new Set(["DI"]))
          : expression.arguments.length === 0),
    )
  );
}

function singleExpression(body, returnStatement) {
  if (!body || body.statements.length !== 1) return undefined;
  const statement = body.statements[0];
  return returnStatement
    ? ts.isReturnStatement(statement) && statement.expression
    : ts.isExpressionStatement(statement) && statement.expression;
}

function forwardingConstructor(member) {
  if (!ts.isConstructorDeclaration(member)) return false;
  if (
    member.parameters.some(
      (parameter) =>
        ts.isParameterPropertyDeclaration(parameter, member) ||
        !diDecorators(parameter, new Set(["inject"])),
    )
  )
    return false;
  const names = parameterNames(member.parameters);
  const expression = singleExpression(member.body, false);
  return Boolean(
    names &&
    expression &&
    ts.isCallExpression(expression) &&
    expression.expression.kind === ts.SyntaxKind.SuperKeyword &&
    expression.arguments.length === names.size &&
    expression.arguments.every(
      (argument, index) =>
        isIdentifier(argument, names) &&
        argument.text === member.parameters[index].name.text,
    ),
  );
}

function emptyClass(statement, parents) {
  return (
    ts.isClassDeclaration(statement) &&
    diDecorators(statement, new Set(["injectable", "injectFromBase"])) &&
    statement.heritageClauses?.some(
      (clause) =>
        clause.token === ts.SyntaxKind.ExtendsKeyword &&
        clause.types.length === 1 &&
        isIdentifier(clause.types[0].expression, parents),
    ) &&
    statement.members.every(forwardingConstructor)
  );
}

function parentCall(node, parents, names) {
  return Boolean(
    node &&
    ts.isCallExpression(node) &&
    isIdentifier(node.expression, parents) &&
    node.arguments.length > 0 &&
    node.arguments.every((argument) => isIdentifier(argument, names)),
  );
}

function forwardingFunction(statement, parents, classes) {
  if (!ts.isFunctionDeclaration(statement)) return false;
  const parameters = parameterNames(statement.parameters);
  if (!parameters) return false;
  const value = singleExpression(statement.body, true);
  const names = new Set([...classes, ...parameters]);
  // Constraints clone the parent list so projects can append their own entries.
  if (value && ts.isArrayLiteralExpression(value)) {
    return (
      statement.name?.text === "constraints" &&
      value.elements.length === 1 &&
      ts.isSpreadElement(value.elements[0]) &&
      parentCall(value.elements[0].expression, parents, parameters)
    );
  }
  return (
    parentCall(value, parents, names) &&
    value.arguments.some((argument) => isIdentifier(argument, classes)) &&
    [...parameters].every((parameter) =>
      value.arguments.some(
        (argument) => ts.isIdentifier(argument) && argument.text === parameter,
      ),
    )
  );
}

function neutralStatement(
  root,
  file,
  statement,
  parents,
  classes,
  area,
  layer,
  markdown,
) {
  if (ts.isImportDeclaration(statement)) {
    if (area === "shared") return typeOnlyImport(statement);
    if (area === "frontend" || area === "mcp")
      return statement.importClause?.isTypeOnly === true;
    const name = statement.moduleSpecifier.text;
    const target = dependency(root, file, name);
    if (fromSinglepage(target) || statement.importClause?.isTypeOnly)
      return true;
    return (
      area === "backend" &&
      ([
        "reflect-metadata",
        "inversify",
        "@sps/shared-backend-api",
        "drizzle-orm/pg-core",
      ].includes(name) ||
        name === "../../service")
    );
  }
  if (ts.isExportDeclaration(statement)) {
    if (area === "shared") return statement.isTypeOnly;
    if (area === "frontend" || area === "mcp") return false;
    const target =
      statement.moduleSpecifier &&
      dependency(root, file, statement.moduleSpecifier.text);
    return fromSinglepage(target);
  }
  if (
    ts.isExpressionStatement(statement) &&
    ts.isStringLiteral(statement.expression)
  ) {
    return statement.expression.text === "use client";
  }
  if (area === "frontend") {
    if (layer === "interface.ts") {
      return (
        ts.isTypeAliasDeclaration(statement) &&
        statement.name.text === "IComponentProps" &&
        emptyVariantProps(statement.type)
      );
    }
    return (
      ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.every(
        (declaration) =>
          ts.isIdentifier(declaration.name) &&
          (markdown
            ? declaration.name.text === "content" &&
              emptyMarkdown(declaration.initializer)
            : declaration.name.text === "variants" &&
              emptyObject(declaration.initializer)),
      )
    );
  }
  if (area === "mcp") {
    return (
      ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.every(
        (declaration) =>
          ts.isIdentifier(declaration.name) &&
          declaration.name.text === "startup" &&
          emptyObject(declaration.initializer),
      )
    );
  }
  if (area === "shared") {
    return (
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      (ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.every((declaration) =>
          emptyRegistry(declaration.initializer),
        ))
    );
  }
  if (ts.isTypeAliasDeclaration(statement))
    return inheritedType(statement.type, parents);
  if (ts.isInterfaceDeclaration(statement)) {
    return (
      !statement.members.length &&
      (!statement.heritageClauses ||
        statement.heritageClauses.every((clause) =>
          clause.types.every((type) => isIdentifier(type.expression, parents)),
        ))
    );
  }
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.every(
      (declaration) =>
        inheritedValue(declaration.initializer, parents) ||
        (area === "backend" &&
          parentCall(declaration.initializer, parents, classes)),
    );
  }
  return (
    area === "backend" &&
    (emptyClass(statement, parents) ||
      forwardingFunction(statement, parents, classes))
  );
}

function isPrivateFrontendStartup(root, file, name) {
  const target = dependency(root, file, name);
  if (!target) return false;
  const targetSource = frameworkSource(root, target);
  if (targetSource?.area !== "frontend") return false;
  if (startupLayer(target, targetSource.path) === undefined) return false;
  // Nested public registries inside a composition merge their own two layers.
  // A variant implementation may only use that effective entrypoint.
  const registry = basename(file).replace(/\.tsx?$/, "");
  return !(
    ["interface", "variants"].includes(registry) &&
    target.replace(/\.tsx?$/, "") ===
      join(dirname(file), "startup", registry) &&
    existsSync(join(dirname(file), "singlepage"))
  );
}

function isPrivateEndpointComponent(root, file, owner, specifier) {
  const target = dependency(root, file, specifier.text);
  const component = target && entityComponent(root, target);
  if (
    !component ||
    component[1] === owner ||
    [undefined, "index", "index.ts"].includes(component[3])
  ) {
    return false;
  }
  const parent = specifier.parent;
  if (ts.isImportDeclaration(parent)) return !typeOnlyImport(parent);
  if (ts.isExportDeclaration(parent)) {
    const clause = parent.exportClause;
    return !(
      parent.isTypeOnly ||
      (clause &&
        ts.isNamedExports(clause) &&
        clause.elements.length &&
        clause.elements.every((entry) => entry.isTypeOnly))
    );
  }
  if (ts.isExternalModuleReference(parent)) return !parent.parent.isTypeOnly;
  return !ts.isLiteralTypeNode(parent);
}

function directDependencies(node, report) {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    report(node.moduleSpecifier);
  }
  if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference) &&
    ts.isStringLiteral(node.moduleReference.expression)
  ) {
    report(node.moduleReference.expression);
  }
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))
  ) {
    const argument = node.arguments[0];
    if (argument && ts.isStringLiteralLike(argument)) report(argument);
  }
  if (
    ts.isImportTypeNode(node) &&
    ts.isLiteralTypeNode(node.argument) &&
    ts.isStringLiteral(node.argument.literal)
  ) {
    report(node.argument.literal);
  }
  ts.forEachChild(node, (child) => directDependencies(child, report));
}

export function checkFrameworkStartup(root = process.cwd()) {
  const violations = [];
  let checked = 0;
  const scope = [
    "libs/modules",
    "libs/shared",
    "libs/middlewares",
    "apps/studio/modules",
    "apps/host/app/api",
    "apps/mcp/content-management",
    "apps/telegram/src/lib/service",
  ];
  for (const file of scope.flatMap((directory) => [
    ...files(join(root, directory)),
  ])) {
    const component = entityComponent(root, file);
    const componentPath = component?.[3];
    const productionComponent =
      componentPath &&
      sourcePattern.test(file) &&
      !testPattern.test(componentPath);
    const report = (message, line = 1) =>
      violations.push({ file: relative(root, file), line, message });
    if (
      productionComponent &&
      componentPath !== "index.ts" &&
      !componentPath.startsWith("src/")
    ) {
      report("Entity frontend component packages expose only index.ts.");
    }
    const relationForm =
      productionComponent &&
      component[2] === "relations" &&
      componentPath.startsWith("src/lib/singlepage/admin-v2/form/");
    const info = frameworkSource(root, file);
    if (!info) continue;
    const { area, path } = info;
    if (!["frontend", "backend", "sdk", "mcp", "shared"].includes(area))
      continue;
    const layer = startupLayer(file, path, area);
    const typescript = file.endsWith(".ts") || file.endsWith(".tsx");
    if (layer === undefined) {
      if (
        relationForm ||
        (area === "frontend" &&
          typescript &&
          path.includes("singlepage") &&
          !/\.(?:spec|test)\.tsx?$/.test(file))
      ) {
        const text = readFileSync(file, "utf8");
        if (!relationForm && !text.includes("startup")) continue;
        const tree = source(file, text);
        directDependencies(tree, (specifier) => {
          const line =
            tree.getLineAndCharacterOfPosition(specifier.getStart(tree)).line +
            1;
          if (isPrivateFrontendStartup(root, file, specifier.text))
            report(
              "Read the frontend variant through its effective public entrypoint.",
              line,
            );
          else if (
            relationForm &&
            isPrivateEndpointComponent(root, file, component[1], specifier)
          )
            report(
              "Import relation endpoint components from @sps/.../frontend/component and select the variant through props.",
              line,
            );
        });
      }
      continue;
    }
    if (!typescript && !file.endsWith(".json")) continue;
    checked += 1;
    if (
      area === "frontend" &&
      (layer.length !== 1 ||
        !["interface.ts", "variants.ts"].includes(layer[0]))
    ) {
      report("Framework frontend variant files belong in Singlepage.");
      continue;
    }
    if (file.endsWith(".json")) {
      let value;
      try {
        value = JSON.parse(readFileSync(file, "utf8"));
      } catch {
        report("Startup dictionary must contain valid JSON.");
        continue;
      }
      if (
        !value ||
        Array.isArray(value) ||
        typeof value !== "object" ||
        Object.keys(value).length
      ) {
        report(
          "Framework defaults belong in Singlepage; the Startup dictionary must be empty.",
        );
      }
      continue;
    }
    const tree = source(file);
    if (tree.parseDiagnostics.length) {
      report("Startup source must parse as TypeScript.");
      continue;
    }
    const parents = parentImports(root, file, tree.statements);
    const classes = new Set(
      tree.statements
        .filter((statement) => emptyClass(statement, parents))
        .map((statement) => statement.name?.text),
    );
    for (const statement of tree.statements) {
      if (
        !neutralStatement(
          root,
          file,
          statement,
          parents,
          classes,
          area,
          layer[0],
          file.includes(`${sep}frontend${sep}markdown${sep}`),
        )
      ) {
        report(
          "Move framework implementation into Singlepage or the public entrypoint; keep Startup as an extension declaration.",
          tree.getLineAndCharacterOfPosition(statement.getStart(tree)).line + 1,
        );
      }
    }
  }
  return { checked, violations };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const result = checkFrameworkStartup();
  console.log(`Framework Startup: ${result.checked} source files checked.`);
  for (const { file, line, message } of result.violations)
    console.error(`${file}:${line}: ${message}`);
  process.exitCode = result.violations.length ? 1 : 0;
}
