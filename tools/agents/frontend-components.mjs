import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sourcePattern = /\.[cm]?tsx?$/;
const testPattern = /(?:\.(?:spec|test|stories)\.|\/__(?:tests|mocks)__\/)/;
const productionPattern =
  /^(libs\/modules\/[^/]+\/(?:models|relations)\/[^/]+\/frontend\/component\/src\/lib)(?:\/|$)/;
const modulePattern =
  /^(libs\/modules\/[^/]+\/frontend\/component\/src\/lib)(?:\/|$)/;
const studioPattern = /^(apps\/studio\/modules\/[^/]+\/[^/]+)(?:\/|$)/;
const hostPattern = /^(apps\/host\/(?:app|src))(?:\/|$)/;
const sharedRoot = "libs/shared/frontend/components/src/lib";
const layerPattern = /\/(singlepage|startup)\/variants\.tsx?$/;
const publicSpsPattern =
  /^@sps\/[^/]+\/(?:models|relations)\/[^/]+\/frontend\/component$/;
const inactiveVariants = new Set([
  // Retired local implementations recorded in the #478 frontend audit. Their
  // public keys must not be reactivated just to satisfy a registration check.
  "libs/modules/host/relations/pages-to-metadata/frontend/component/src/lib/singlepage/default",
  "libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/identity/create-default",
  "libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/social-module/profile/chat/delete",
  "libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/authentication/email-and-password/authentication-form-default",
]);

function scope(file) {
  for (const [pattern, kind] of [
    [productionPattern, "production"],
    [modulePattern, "module"],
    [studioPattern, "studio"],
    [hostPattern, "host"],
  ]) {
    const match = file.match(pattern);
    if (match) return { root: match[1], kind };
  }
  if (file.startsWith(`${sharedRoot}/`))
    return { root: sharedRoot, kind: "shared" };
}

function eligible(file) {
  return sourcePattern.test(file) && !testPattern.test(file) && scope(file);
}

function trackedFiles(root) {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }).split("\0");
}

function sourceFiles(root, directory) {
  const absolute = join(root, directory);
  if (!existsSync(absolute)) return [];
  if (!statSync(absolute).isDirectory())
    return eligible(directory) ? [directory] : [];
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    if (["node_modules", ".next", "dist", "coverage"].includes(entry.name))
      return [];
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(root, file);
    return eligible(file) ? [file] : [];
  });
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

function unwrap(node) {
  while (
    node &&
    (ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isTypeAssertionExpression(node))
  ) {
    node = node.expression;
  }
  return node;
}

function directives(source) {
  const result = [];
  for (const statement of source.statements) {
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isStringLiteral(statement.expression)
    )
      break;
    result.push(statement.expression.text);
  }
  return result;
}

function imports(source) {
  const result = new Map();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    const specifier = statement.moduleSpecifier.text;
    const clause = statement.importClause;
    if (clause?.name)
      result.set(clause.name.text, { specifier, imported: "default" });
    const bindings = clause?.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings))
      result.set(bindings.name.text, { specifier, imported: "*" });
    if (bindings && ts.isNamedImports(bindings)) {
      for (const binding of bindings.elements) {
        result.set(binding.name.text, {
          specifier,
          imported: (binding.propertyName ?? binding.name).text,
        });
      }
    }
  }
  return result;
}

function declaration(source, name) {
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const item of statement.declarationList.declarations) {
        if (ts.isIdentifier(item.name) && item.name.text === name) return item;
      }
    } else if (
      (ts.isTypeAliasDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isFunctionDeclaration(statement)) &&
      statement.name?.text === name
    ) {
      return statement;
    }
  }
}

function exportedName(source, name) {
  const item = declaration(source, name);
  const statement =
    item && ts.isVariableDeclaration(item) ? item.parent.parent : item;
  if (
    statement &&
    ts.canHaveModifiers(statement) &&
    ts
      .getModifiers(statement)
      ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
  )
    return true;
  return source.statements.some(
    (statement) =>
      ts.isExportDeclaration(statement) &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause) &&
      statement.exportClause.elements.some((entry) => entry.name.text === name),
  );
}

function objectInitializer(source, name) {
  const item = declaration(source, name);
  const initializer =
    item && ts.isVariableDeclaration(item) && unwrap(item.initializer);
  if (initializer && ts.isObjectLiteralExpression(initializer))
    return initializer;
}

function textKey(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
  if (ts.isComputedPropertyName(name)) {
    const expression = unwrap(name.expression);
    if (ts.isStringLiteralLike(expression)) return expression.text;
  }
}

function referenced(node, names) {
  let found = false;
  walk(node, (child) => {
    if (ts.isIdentifier(child) && names.has(child.text)) found = true;
  });
  return found;
}

/** A literal per variant, or a typed key map used by several registered keys. */
function variantLiterals(workspace, file) {
  const source = workspace.read(file);
  const direct = declaration(source, "variant");
  const initializer =
    direct && ts.isVariableDeclaration(direct) && unwrap(direct.initializer);
  if (initializer && ts.isStringLiteralLike(initializer))
    return [initializer.text];
  const importedLiteral = workspace.constant(file, "variant");
  if (importedLiteral !== undefined) return [importedLiteral];
  const literals = new Set();
  const props = declaration(source, "IComponentProps");
  const collect = (type) => {
    const types = ts.isUnionTypeNode(type) ? type.types : [type];
    for (const value of types) {
      if (ts.isLiteralTypeNode(value) && ts.isStringLiteralLike(value.literal))
        literals.add(value.literal.text);
      if (
        ts.isTypeOperatorNode(value) &&
        value.operator === ts.SyntaxKind.KeyOfKeyword &&
        ts.isTypeQueryNode(value.type)
      ) {
        const map = objectInitializer(
          source,
          value.type.exprName.getText(source),
        );
        for (const property of map?.properties ?? []) {
          if (property.name && textKey(property.name))
            literals.add(textKey(property.name));
        }
      }
    }
  };
  walk(source, (node) => {
    if (
      ts.isPropertySignature(node) &&
      textKey(node.name) === "variant" &&
      node.type
    )
      collect(node.type);
    if (
      props &&
      ts.isTypeAliasDeclaration(node) &&
      node !== props &&
      referenced(props, new Set([node.name.text]))
    )
      collect(node.type);
  });
  return [...literals];
}

function propertyBinding(property) {
  if (ts.isShorthandPropertyAssignment(property)) return property.name.text;
  if (ts.isPropertyAssignment(property)) {
    const initializer = unwrap(property.initializer);
    if (ts.isIdentifier(initializer)) return initializer.text;
  }
}

function resolveAlias(specifier) {
  if (publicSpsPattern.test(specifier)) {
    return [`libs/modules/${specifier.slice(5)}/index.ts`];
  }
  if (
    /^@sps\/[^/]+\/(?:models|relations)\/[^/]+\/sdk\/model$/.test(specifier)
  ) {
    return [`libs/modules/${specifier.slice(5)}/index.ts`];
  }
  if (specifier.startsWith("@sps/shared-frontend-components/")) {
    return [
      `${sharedRoot}/${specifier.slice("@sps/shared-frontend-components/".length)}`,
    ];
  }
  return [];
}

function createWorkspace(root) {
  const cache = new Map();
  function read(file) {
    if (!file || !existsSync(join(root, file))) return;
    if (!cache.has(file)) {
      cache.set(
        file,
        ts.createSourceFile(
          file,
          readFileSync(join(root, file), "utf8"),
          ts.ScriptTarget.Latest,
          true,
        ),
      );
    }
    return cache.get(file);
  }
  function locate(base) {
    return [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}/index.ts`,
      `${base}/index.tsx`,
    ].find((path) => {
      const absolute = join(root, path);
      return existsSync(absolute) && statSync(absolute).isFile();
    });
  }
  function resolveImport(file, specifier) {
    if (specifier.startsWith(".")) {
      return locate(
        relative(root, resolve(root, dirname(file), specifier)).replaceAll(
          "\\",
          "/",
        ),
      );
    }
    return resolveAlias(specifier).map(locate).find(Boolean);
  }
  function isClient(file, name, seen = new Set()) {
    const key = `${file}:${name}`;
    if (!file || seen.has(key)) return false;
    seen.add(key);
    const source = read(file);
    if (!source) return false;
    if (directives(source).includes("use client")) return true;
    if (declaration(source, name)) return false;
    // Trace the selected re-export, rather than inheriting the runtime of an
    // unrelated client helper exported from the same package.
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        !statement.moduleSpecifier ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      )
        continue;
      const target = resolveImport(file, statement.moduleSpecifier.text);
      if (!statement.exportClause && isClient(target, name, seen)) return true;
      if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
        const entry = statement.exportClause.elements.find(
          (entry) => entry.name.text === name,
        );
        if (
          entry &&
          isClient(target, (entry.propertyName ?? entry.name).text, seen)
        )
          return true;
      }
    }
    return false;
  }
  function constant(file, name, seen = new Set()) {
    const source = read(file);
    const key = `${file}:${name}`;
    if (!source || seen.has(key)) return;
    seen.add(key);
    const item = declaration(source, name);
    if (item && ts.isVariableDeclaration(item)) {
      const expression = unwrap(item.initializer);
      if (expression && ts.isStringLiteralLike(expression))
        return expression.text;
      if (expression && ts.isIdentifier(expression))
        return constant(file, expression.text, seen);
    }
    const binding = imports(source).get(name);
    if (binding)
      return constant(
        resolveImport(file, binding.specifier),
        binding.imported,
        seen,
      );
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        !statement.moduleSpecifier ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      )
        continue;
      const target = resolveImport(file, statement.moduleSpecifier.text);
      if (!statement.exportClause) {
        const found = constant(target, name, seen);
        if (found !== undefined) return found;
      } else if (ts.isNamedExports(statement.exportClause)) {
        const entry = statement.exportClause.elements.find(
          (entry) => entry.name.text === name,
        );
        if (entry)
          return constant(
            target,
            (entry.propertyName ?? entry.name).text,
            seen,
          );
      }
    }
  }
  return { read, locate, resolveImport, isClient, constant };
}

function reportAt(source, node) {
  return (
    source.getLineAndCharacterOfPosition(node?.getStart(source) ?? 0).line + 1
  );
}

function registryKey(workspace, file, property, names, literals) {
  const key = textKey(property.name);
  if (key !== undefined) return key;
  if (!ts.isComputedPropertyName(property.name)) return;
  const expression = unwrap(property.name.expression);
  if (!ts.isIdentifier(expression)) return;
  const binding = names.get(expression.text);
  if (binding?.imported === "variant" && literals.length === 1)
    return literals[0];
  const source =
    binding && workspace.read(workspace.resolveImport(file, binding.specifier));
  const item = source && declaration(source, binding.imported);
  const initializer =
    item && ts.isVariableDeclaration(item) && unwrap(item.initializer);
  if (initializer && ts.isStringLiteralLike(initializer))
    return initializer.text;
}

function variantEntry(target) {
  if (
    !target ||
    (!/(?:^|\/)index\.tsx?$/.test(target) && !/\/Component\.tsx$/.test(target))
  )
    return;
  return dirname(target);
}

function typeMember(workspace, layerFile, variantDir) {
  const source = workspace.read(layerFile);
  if (!source) return false;
  const props = declaration(source, "IComponentProps");
  if (!props) return exportedName(source, "IComponentProps");
  const names = imports(source);
  const aliases = new Set();
  for (const [name, binding] of names) {
    const target = workspace.resolveImport(layerFile, binding.specifier);
    if (target && dirname(target) === variantDir) aliases.add(name);
  }
  if (aliases.size && referenced(props, aliases)) return true;
  // Studio derives its public props directly from the effective registry.
  const registryNames = new Set(
    [...names]
      .filter(([, binding]) => binding.specifier === "./variants")
      .map(([name]) => name),
  );
  return registryNames.size > 0 && referenced(props, registryNames);
}

function registryEntries(workspace, file, report) {
  const source = workspace.read(file);
  const object = source && objectInitializer(source, "variants");
  if (!object) {
    report(
      "registry-trace",
      file,
      1,
      null,
      "Trace the effective registry expression and its public keys.",
      "review",
    );
    return [];
  }
  const names = imports(source);
  const entries = [];
  for (const property of object.properties) {
    if (ts.isSpreadAssignment(property)) {
      report(
        "registry-trace",
        file,
        reportAt(source, property),
        null,
        "Trace keys contributed by this layer registry spread.",
        "review",
      );
      continue;
    }
    if (!property.name) continue;
    const binding = names.get(propertyBinding(property));
    if (!binding?.specifier.startsWith(".")) continue; // Shared hidden or imported shared component.
    const target = workspace.resolveImport(file, binding.specifier);
    const dir = variantEntry(target);
    if (!dir) {
      report(
        "variant-entry",
        file,
        reportAt(source, property),
        textKey(property.name) ?? null,
        "Registered local variant has no resolvable public entrypoint.",
      );
      continue;
    }
    const interfaceFile = `${dir}/interface.ts`;
    const contract = workspace.read(interfaceFile);
    const literals = contract ? variantLiterals(workspace, interfaceFile) : [];
    const key = registryKey(workspace, file, property, names, literals);
    const line = reportAt(source, property);
    if (!key) {
      report(
        "registry-trace",
        file,
        line,
        null,
        "Trace the computed variant key to its interface literal.",
        "review",
      );
    } else if (!contract) {
      report(
        "variant-interface",
        file,
        line,
        key,
        "Registered local variant has no interface.ts.",
      );
    } else if (!literals.length) {
      const variant = declaration(contract, "variant");
      if (
        variant &&
        ts.isVariableDeclaration(variant) &&
        variant.initializer &&
        ts.isIdentifier(unwrap(variant.initializer))
      ) {
        report(
          "variant-literal-trace",
          interfaceFile,
          reportAt(contract, variant),
          key,
          "Trace the imported discriminator to its exported literal.",
          "review",
        );
      } else {
        report(
          "variant-literal",
          interfaceFile,
          1,
          key,
          "The variant interface must declare a literal discriminator or typed key map.",
        );
      }
    } else if (!literals.includes(key)) {
      report(
        "variant-literal",
        file,
        line,
        key,
        `Registry key does not match the interface discriminator (${literals.join(", ")}).`,
      );
    }
    const responseContract =
      file.startsWith("apps/host/app/api/telegram-generator/response/") &&
      contract &&
      exportedName(contract, "IResponseProps");
    if (
      contract &&
      !responseContract &&
      !exportedName(contract, "IComponentProps")
    )
      report(
        "variant-interface",
        interfaceFile,
        1,
        key ?? null,
        "Export IComponentProps for the public inputs.",
      );
    if (
      contract &&
      scope(file).kind === "production" &&
      literals.length === 1 &&
      !exportedName(contract, "variant")
    )
      report(
        "variant-literal-export",
        interfaceFile,
        1,
        key ?? null,
        "Export the literal variant name from the owning interface.",
      );
    const layerInterface = `${dirname(file)}/interface.ts`;
    if (contract && !typeMember(workspace, layerInterface, dir))
      report(
        "variant-union",
        workspace.read(layerInterface) ? layerInterface : file,
        1,
        key ?? null,
        "The layer's public IComponentProps must include this registered variant.",
      );
    if (
      contract &&
      scope(file).kind === "production" &&
      workspace.read(`${dir}/Component.tsx`)
    ) {
      const entrySource = workspace.read(target);
      const sharedDefault =
        entrySource &&
        [...imports(entrySource).values()].some(
          ({ specifier }) =>
            specifier === "@sps/shared-frontend-components/singlepage/default",
        );
      if (sharedDefault && !exportedName(contract, "IComponentPropsExtended"))
        report(
          "loaded-interface",
          interfaceFile,
          1,
          key ?? null,
          "Shared default rendering requires an IComponentPropsExtended loaded-result contract.",
        );
    }
    entries.push({ dir, key: key ?? (literals.join("|") || null), target });
  }
  return entries;
}

function checkRoot(workspace, root, report) {
  const base = workspace.locate(`${root}/singlepage/variants`);
  const startup = workspace.locate(`${root}/startup/variants`);
  if (!base || !startup) return;
  const file = workspace.locate(`${root}/variants`);
  const source = workspace.read(file);
  if (!source) {
    report(
      "effective-registry",
      base,
      1,
      null,
      "The public variant registry must merge Singlepage and Startup.",
    );
    return;
  }
  const names = imports(source);
  const object = objectInitializer(source, "variants");
  const layers =
    object?.properties.flatMap((property) => {
      if (
        !ts.isSpreadAssignment(property) ||
        !ts.isIdentifier(property.expression)
      )
        return [];
      const binding = names.get(property.expression.text);
      return binding?.specifier ? [binding.specifier] : [];
    }) ?? [];
  const baseIndex = layers.findIndex(
    (layer) => layer === "./singlepage/variants",
  );
  const startupIndex = layers.findIndex(
    (layer) => layer === "./startup/variants",
  );
  if (baseIndex < 0 || startupIndex < 0 || baseIndex >= startupIndex)
    report(
      "effective-registry",
      file,
      1,
      null,
      "Merge Singlepage first and Startup second in the effective public registry.",
    );

  const contractFile = `${root}/interface.ts`;
  const contract = workspace.read(contractFile);
  const props = contract && declaration(contract, "IComponentProps");
  if (props) {
    const names = imports(contract);
    const mappedRegistry = new Set(
      [...names]
        .filter(([, binding]) => binding.specifier === "./variants")
        .map(([name]) => name),
    );
    const baseTypes = new Set(
      [...names]
        .filter(([, binding]) => binding.specifier === "./singlepage/interface")
        .map(([name]) => name),
    );
    const startupTypes = new Set(
      [...names]
        .filter(([, binding]) => binding.specifier === "./startup/interface")
        .map(([name]) => name),
    );
    const mapped = mappedRegistry.size && referenced(props, mappedRegistry);
    let excludesBase = false;
    walk(props, (node) => {
      if (
        ts.isTypeReferenceNode(node) &&
        node.typeName.getText(contract) === "Exclude" &&
        referenced(node, baseTypes) &&
        referenced(node, startupTypes)
      )
        excludesBase = true;
    });
    if (!mapped && (!excludesBase || !referenced(props, startupTypes)))
      report(
        "effective-props",
        contractFile,
        reportAt(contract, props),
        null,
        "Public props must omit overridden Singlepage keys and retain Startup's props, or derive them from the effective registry.",
      );
  } else {
    report(
      "effective-props",
      file,
      1,
      null,
      "The public entrypoint needs an effective IComponentProps contract.",
    );
  }

  const entry =
    workspace.locate(`${root}/index`) ?? workspace.locate(`${root}/Component`);
  const dispatch = workspace.read(entry);
  if (!dispatch) return;
  const registryAliases = new Set(
    [...imports(dispatch)]
      .filter(([, binding]) => binding.specifier === "./variants")
      .map(([name]) => name),
  );
  let lookup;
  const guards = [];
  walk(dispatch, (node) => {
    if (
      ts.isElementAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      registryAliases.has(node.expression.text)
    )
      lookup ??= node;
    if (
      ts.isCallExpression(node) &&
      /^(Object\.hasOwn|Object\.prototype\.hasOwnProperty\.call)$/.test(
        node.expression.getText(dispatch),
      ) &&
      node.arguments[0] &&
      ts.isIdentifier(node.arguments[0]) &&
      registryAliases.has(node.arguments[0].text)
    )
      guards.push(node);
  });
  const guarded =
    lookup &&
    guards.some(
      (guard) =>
        guard.getStart(dispatch) < lookup.getStart(dispatch) &&
        guard.arguments[0]?.getText(dispatch) ===
          lookup.expression.getText(dispatch) &&
        unwrap(guard.arguments[1])?.getText(dispatch) ===
          unwrap(lookup.argumentExpression).getText(dispatch),
    );
  if (lookup && !guarded)
    report(
      "own-variant-key",
      entry,
      reportAt(dispatch, lookup),
      null,
      "Check that the requested variant is an own key of the effective registry before looking it up.",
    );
}

function taintedProps(source) {
  const names = new Set();
  function addRest(binding) {
    if (ts.isIdentifier(binding)) names.add(binding.text);
    if (ts.isObjectBindingPattern(binding)) {
      for (const element of binding.elements)
        if (element.dotDotDotToken) addRest(element.name);
    }
  }
  walk(source, (node) => {
    if (!ts.isFunctionLike(node)) return;
    const parameter = node.parameters[0];
    if (!parameter) return;
    const parent = node.parent;
    const name =
      node.name?.getText(source) ??
      (ts.isVariableDeclaration(parent) ? parent.name.getText(source) : "");
    if (
      name === "Component" ||
      name === "ChildComponent" ||
      parameter.type?.getText(source).includes("IComponentProps")
    )
      addRest(parameter.name);
  });
  function tainted(expression) {
    const node = unwrap(expression);
    if (!node) return false;
    if (ts.isIdentifier(node)) return names.has(node.text);
    if (ts.isObjectLiteralExpression(node))
      return node.properties.some(
        (entry) => ts.isSpreadAssignment(entry) && tainted(entry.expression),
      );
    if (ts.isConditionalExpression(node))
      return tainted(node.whenTrue) || tainted(node.whenFalse);
    return false;
  }
  let previous;
  do {
    previous = names.size;
    walk(source, (node) => {
      if (ts.isVariableDeclaration(node) && tainted(node.initializer))
        addRest(node.name);
    });
  } while (names.size !== previous);
  return tainted;
}

function jsxAttribute(element, name) {
  return element.attributes.properties.find(
    (attribute) =>
      ts.isJsxAttribute(attribute) && attribute.name.getText() === name,
  );
}

function attributeExpression(attribute) {
  if (!attribute?.initializer) return;
  if (ts.isJsxExpression(attribute.initializer))
    return unwrap(attribute.initializer.expression);
  return attribute.initializer;
}

function usesMapIndex(element, expression) {
  if (!expression) return false;
  const identifiers = new Set();
  walk(expression, (node) => {
    if (
      ts.isIdentifier(node) &&
      !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
    )
      identifiers.add(node.text);
  });
  for (let ancestor = element.parent; ancestor; ancestor = ancestor.parent) {
    if (!ts.isArrowFunction(ancestor) && !ts.isFunctionExpression(ancestor))
      continue;
    const parameter = ancestor.parameters.find(
      ({ name }, index) =>
        index === 1 && ts.isIdentifier(name) && identifiers.has(name.text),
    );
    if (!parameter) continue;
    const call = ancestor.parent;
    return (
      parameter === ancestor.parameters[1] &&
      ts.isCallExpression(call) &&
      ts.isPropertyAccessExpression(call.expression) &&
      call.expression.name.text === "map"
    );
  }
  return false;
}

function explicitObject(expression) {
  const node = unwrap(expression);
  if (!node) return false;
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        !ts.isSpreadAssignment(property) || explicitObject(property.expression),
    );
  }
  return (
    ts.isConditionalExpression(node) &&
    explicitObject(node.whenTrue) &&
    explicitObject(node.whenFalse)
  );
}

function checkView(workspace, file, variant, exact, entrypoints, report) {
  const source = workspace.read(file);
  if (!source) return;
  const client = directives(source).includes("use client");
  const basename = file.slice(file.lastIndexOf("/") + 1);
  const view = basename === "Component.tsx";
  const names = imports(source);
  const hookNames = new Set(
    [...names]
      .filter(
        ([, { specifier, imported }]) =>
          /^(react|react-hook-form|next\/navigation)$/.test(specifier) &&
          /^use[A-Z]/.test(imported) &&
          imported !== "useId",
      )
      .map(([name]) => name),
  );
  let hook;
  if (view && !client) {
    walk(source, (node) => {
      if (!ts.isCallExpression(node)) return;
      const name = node.expression.getText(source);
      if (
        hookNames.has(name) ||
        /^(React\.)use(?:State|Effect|LayoutEffect|Memo|Callback|Ref|Context|Reducer|Transition|SyncExternalStore)\b/.test(
          name,
        )
      )
        hook ??= node;
    });
  }
  if (view && (client || hook)) {
    const level = exact ? "violation" : "review";
    report(
      "component-view-runtime",
      file,
      client ? 1 : reportAt(source, hook),
      variant,
      client
        ? "Component.tsx contains a client directive; keep the view server-compatible and move interactive behavior to ClientComponent.tsx."
        : "Component.tsx invokes a hook; move interactive state to ClientComponent.tsx or verify that this is a standalone helper.",
      level,
    );
  }

  const targets = new Map();
  for (const [name, binding] of names) {
    const target = workspace.resolveImport(file, binding.specifier);
    const localClient =
      /\/(?:ClientComponent|ClientAction)(?:\.tsx)?$/.test(binding.specifier) ||
      workspace.isClient(target, binding.imported);
    const publicSps =
      binding.imported === "Component" &&
      (publicSpsPattern.test(binding.specifier) ||
        (target &&
          productionPattern.test(target) &&
          (entrypoints.has(target) ||
            /\/src\/lib\/index\.tsx?$/.test(target))));
    if (localClient || publicSps) targets.set(name, { localClient, publicSps });
  }
  const tainted = view ? taintedProps(source) : () => false;
  const widget =
    /^(libs\/modules\/[^/]+\/models\/widget\/frontend\/component\/src\/lib|apps\/studio\/modules\/[^/]+\/widget)\/(?:singlepage|startup)\//.test(
      file,
    );
  const adminTable = /\/(?:admin|admin-v2)\/(?:table|parent-table)\//.test(
    file,
  );
  walk(source, (node) => {
    if (!ts.isJsxOpeningElement(node) && !ts.isJsxSelfClosingElement(node))
      return;
    const tag = node.tagName.getText(source);
    const target = targets.get(tag);
    const role = attributeExpression(jsxAttribute(node, "role"));
    const rowImport = names.get(tag)?.specifier;
    const key = jsxAttribute(node, "key");
    if (
      adminTable &&
      (/TableRow$/.test(tag) || /\/table-row$/.test(rowImport ?? "")) &&
      usesMapIndex(node, attributeExpression(key))
    )
      report(
        "admin-row-index-key",
        file,
        reportAt(source, key),
        variant,
        "Use the record ID as the table row key so sorting and refetching preserve row state.",
      );
    if (
      widget &&
      (tag === "main" ||
        (role && ts.isStringLiteralLike(role) && role.text === "main"))
    )
      report(
        "widget-main",
        file,
        reportAt(source, node),
        variant,
        "Composable Widget content belongs inside the primary Host Layout landmark; use the element matching its own content semantics.",
      );
    if (view && !client && target?.localClient) {
      for (const attribute of node.attributes.properties) {
        if (!ts.isJsxSpreadAttribute(attribute)) continue;
        if (tainted(attribute.expression)) {
          report(
            "client-props-spread",
            file,
            reportAt(source, attribute),
            variant,
            `Select explicit UI props for ${tag}; the spread forwards the reader's props or a derived alias/rest object.`,
          );
        } else if (!explicitObject(attribute.expression)) {
          report(
            "client-props-trace",
            file,
            reportAt(source, attribute),
            variant,
            `Trace the spread passed to ${tag} and establish that only explicit serializable UI fields cross the runtime boundary.`,
            "review",
          );
        }
      }
    }
    if (client && target?.publicSps) {
      const attribute = jsxAttribute(node, "isServer");
      const expression = attributeExpression(attribute);
      const spreads = node.attributes.properties.filter(
        ts.isJsxSpreadAttribute,
      );
      const laterSpread =
        attribute && spreads.some((spread) => spread.pos > attribute.pos);
      if (expression?.kind === ts.SyntaxKind.FalseKeyword && !laterSpread)
        return;
      const dynamic =
        laterSpread ||
        (!attribute && spreads.length > 0) ||
        (expression &&
          ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(
            expression.kind,
          ) &&
          !ts.isStringLiteralLike(expression));
      report(
        dynamic ? "client-runtime-trace" : "client-runtime",
        file,
        reportAt(source, attribute ?? node),
        variant,
        `Nested SPS ${tag} in a client file must execute with isServer={false}.${dynamic ? " Trace the dynamic value/spread at this call site." : ""}`,
        dynamic ? "review" : "violation",
      );
    }
  });
}

/** Checks working versions of tracked sources, or the owners of explicit paths. */
export function checkFrontendComponents(root, files) {
  root = resolve(root);
  const workspace = createWorkspace(root);
  const selected = files
    ? new Set(
        files
          .map((file) =>
            relative(root, resolve(root, file)).replaceAll("\\", "/"),
          )
          .map(scope)
          .filter(Boolean)
          .map(({ root }) => root),
      )
    : undefined;
  const paths = [
    ...new Set(
      (selected
        ? [...selected].flatMap((directory) => sourceFiles(root, directory))
        : trackedFiles(root)
      ).filter(eligible),
    ),
  ]
    .filter((file) => existsSync(join(root, file)))
    .sort();
  const violations = [];
  const review = [];
  const report = (rule, path, line, variant, reason, level = "violation") => {
    (level === "review" ? review : violations).push({
      rule,
      path,
      line,
      variant,
      reason,
    });
  };
  const variants = new Map();
  const entrypoints = new Set();
  const registryRoots = new Set();
  for (const file of paths.filter(
    (file) =>
      layerPattern.test(file) &&
      ["production", "studio", "host"].includes(scope(file).kind),
  )) {
    const entries = registryEntries(workspace, file, report);
    registryRoots.add(dirname(dirname(file)));
    for (const entry of entries) {
      entrypoints.add(entry.target);
      variants.set(entry.dir, [...(variants.get(entry.dir) ?? []), entry.key]);
    }
  }
  for (const root of registryRoots) checkRoot(workspace, root, report);
  for (const file of paths.filter(
    (file) =>
      file.endsWith("/interface.ts") && scope(file).kind === "production",
  )) {
    const dir = dirname(file);
    if (
      variants.has(dir) ||
      inactiveVariants.has(dir) ||
      !/\/(singlepage|startup)\/.+/.test(dir)
    )
      continue;
    const contract = workspace.read(file);
    const literals = contract && variantLiterals(workspace, file);
    const entry = workspace.locate(`${dir}/index`);
    if (literals?.length && entry)
      report(
        "unregistered-variant",
        file,
        1,
        literals.join("|"),
        "The local variant has an interface and entrypoint but is not registered in its owning layer.",
      );
  }
  for (const file of paths.filter((file) => file.endsWith(".tsx"))) {
    const kind = scope(file).kind;
    let directory = dirname(file);
    const exact =
      variants.has(directory) || ["module", "host", "shared"].includes(kind);
    while (
      !variants.has(directory) &&
      directory !== scope(file).root &&
      directory.includes("/")
    )
      directory = dirname(directory);
    const variant = variants.get(directory)?.filter(Boolean).join("|") || null;
    checkView(workspace, file, variant, exact, entrypoints, report);
  }
  const sort = (left, right) =>
    left.path.localeCompare(right.path) ||
    left.line - right.line ||
    left.rule.localeCompare(right.rule) ||
    String(left.variant).localeCompare(String(right.variant));
  violations.sort(sort);
  review.sort(sort);
  return { files: paths.length, variants: variants.size, violations, review };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const args = process.argv.slice(2);
  const files = args.filter((arg) => arg !== "--json" && arg !== "--");
  const result = checkFrontendComponents(
    root,
    files.length ? files : undefined,
  );
  if (args.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const [level, findings] of [
      ["violation", result.violations],
      ["review", result.review],
    ]) {
      for (const { rule, path, line, variant, reason } of findings)
        console.log(
          `${path}:${line}: ${level} ${rule}${variant ? ` (${variant})` : ""}: ${reason}`,
        );
    }
    console.log(
      `Frontend components: ${result.files} source files, ${result.variants} registered variant directories, ${result.violations.length} violations, ${result.review.length} trace candidates.`,
    );
  }
  if (result.violations.length) process.exitCode = 1;
}
