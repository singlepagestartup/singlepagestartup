import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Inventory runtime SQL, including calls added outside repository files.
// Migrations/repair scripts are writers and are covered by database capture.
const files = execFileSync(
  "rg",
  [
    "--files",
    "libs/modules",
    "-g",
    "**/backend/app/api/**/*.ts",
    "-g",
    "!*.spec.ts",
    "-g",
    "!*.test.ts",
  ],
  { encoding: "utf8" },
)
  .trim()
  .split("\n");
// Bind the local TypeScript calls, without loading packages or building the workspace.
const candidates = new Set(
  files.filter((file) =>
    /\b(?:select|selectDistinct|selectDistinctOn|unsafe|execute|fetch|trackRepositoryRead|Table)\b/.test(
      readFileSync(file, "utf8"),
    ),
  ),
);
const program = ts.createProgram(files, {
  noLib: true,
  noResolve: true,
  types: [],
  baseUrl: process.cwd(),
  paths: { "@sps/*": ["libs/modules/*"] },
  moduleResolution: ts.ModuleResolutionKind.Node10,
  target: ts.ScriptTarget.Latest,
});
const checker = program.getTypeChecker();
const owner = (node) => ts.findAncestor(node.parent, ts.isFunctionLike);
const declaration = (node) =>
  checker.getSymbolAtLocation(node)?.declarations?.[0];
const callee = (call) => checker.getResolvedSignature(call)?.declaration;
const queries = [],
  findings = [],
  callers = new Map(),
  registrations = new Map();
let fetches = 0,
  trackedInternalFetches = 0;
function add(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}
function report(node, reason) {
  const file = node.getSourceFile();
  const line = file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  findings.push(`${file.fileName}:${line}: ${reason}`);
}

// A Drizzle SELECT reads its FROM and JOIN sources. Each subquery is visited
// separately. An unrelated selector such as schedule.select(states) has no FROM.
function sources(call) {
  const method = call.expression.name.text;
  if (method === "execute" || method === "unsafe") {
    const argument = call.arguments[0]?.getText() ?? "";
    if (method === "execute" && !/^sql\b/.test(argument)) return;
    if (
      !/\bselect\b/i.test(argument) &&
      /\b(?:update|insert|delete)\b/i.test(argument)
    )
      return;
    const tables = [...argument.matchAll(/\b(?:from|join)\s+([^\s]+)/gi)].map(
      (m) => m[1],
    );
    // Locks, clock checks and schema inspection do not return reusable entity data.
    if (
      tables.every((t) =>
        /^(pg_\w+|sps_consistency\.resource|clock_timestamp\(\))/i.test(t),
      ) &&
      /\b(?:pg_|sps_consistency\.resource)/i.test(argument)
    )
      return;
    return tables
      .flatMap((t) => t.match(/^\$\{(\w+)\}/)?.[1] ?? [])
      .map((t) => key(call, t));
  }
  if (!["select", "selectDistinct", "selectDistinctOn"].includes(method))
    return;
  let chain = call;
  while (
    ts.isPropertyAccessExpression(chain.parent) &&
    ts.isCallExpression(chain.parent.parent)
  )
    chain = chain.parent.parent;
  if (
    !owner(call) &&
    call.expression.expression.getText() === "new QueryBuilder()"
  )
    return;
  const tables = fromTables(chain);
  return tables.length ? tables : undefined;
}

function fromTables(chain) {
  const sources = [];
  while (
    ts.isCallExpression(chain) &&
    ts.isPropertyAccessExpression(chain.expression)
  ) {
    if (/^(from|\w*Join\w*)$/.test(chain.expression.name.text))
      sources.push(chain.arguments[0]);
    chain = chain.expression.expression;
  }
  return sources;
}

// Canonicalize aliases across modules. "Table" in a caller may refer to a
// different relation than "Table" in its helper.
const imports = new Map();
function key(node, name = node.getText()) {
  return imports.get(node.getSourceFile())?.get(name) ?? name;
}
function tableName(node) {
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node))
    return tableName(node.expression);
  const binding = declaration(node);
  const call = binding?.initializer ?? node;
  if (
    binding &&
    ts.isVariableDeclaration(binding) &&
    binding.parent.flags & ts.NodeFlags.Const &&
    ts.isPropertyAccessExpression(call) &&
    call.getText() === "this.Table"
  )
    return "this.Table";
  if (ts.isPropertyAccessExpression(call) && call.name.text === "records")
    return key(call);
  if (ts.isCallExpression(call) && call.expression.getText() === "alias")
    return tableName(call.arguments[0]);
  return key(node);
}

// SQL built locally is audited where it is declared. A shared QueryBuilder
// constant has no database, so check its sources wherever they are consumed.
function derived(node) {
  const init = node && declaration(node)?.initializer;
  if (
    !init ||
    !ts.isAwaitExpression(init) ||
    !ts.isCallExpression(init.expression)
  )
    return false;
  const statements = callee(init.expression)?.body?.statements;
  const returns = statements?.filter(ts.isReturnStatement);
  return (
    returns?.length &&
    returns.every((r) => r.expression?.expression?.name?.text === "as")
  );
}

// A local SELECT is checked at its declaration, including every call site
// of the method that built it. An unknown builder still needs a dependency.
function inlineSelect(node) {
  if (!ts.isCallExpression(node) || node.expression.name?.text !== "as")
    return false;
  let call = node.expression.expression;
  while (
    ts.isCallExpression(call) &&
    ts.isPropertyAccessExpression(call.expression)
  ) {
    if (sources(call)?.length) return true;
    const fn = callee(call);
    if (fn?.body && fn.getSourceFile() === node.getSourceFile()) {
      const returns = fn.body.statements?.filter(ts.isReturnStatement);
      if (
        returns?.length &&
        returns.every((r) => {
          let query = r.expression;
          while (
            query &&
            ts.isCallExpression(query) &&
            ts.isPropertyAccessExpression(query.expression)
          ) {
            if (sources(query)?.length) return true;
            query = query.expression.expression;
          }
          return false;
        })
      )
        return true;
    }
    call = call.expression.expression;
  }
  return false;
}

// A helper may return several projections. Resolve each named field back
// to the records it returned. A sibling's registration cannot cover it.
function trackedField(binding) {
  if (
    !binding ||
    !ts.isBindingElement(binding) ||
    binding.initializer ||
    binding.dotDotDotToken ||
    !ts.isObjectBindingPattern(binding.parent)
  )
    return false;
  const variable = binding.parent.parent;
  if (
    !ts.isVariableDeclaration(variable) ||
    !(variable.parent.flags & ts.NodeFlags.Const)
  )
    return false;
  const init = variable.initializer;
  if (
    !init ||
    !ts.isAwaitExpression(init) ||
    !ts.isCallExpression(init.expression)
  )
    return false;
  const fn = callee(init.expression);
  const statement = fn?.body?.statements?.at(-1);
  if (
    !statement ||
    !ts.isReturnStatement(statement) ||
    !statement.expression ||
    !ts.isObjectLiteralExpression(statement.expression)
  )
    return false;
  // Do not infer a single source when another branch can return a different object.
  function returns(node) {
    if (ts.isFunctionLike(node)) return false;
    return ts.isReturnStatement(node) || ts.forEachChild(node, returns);
  }
  if (fn.body.statements.slice(0, -1).some(returns)) return false;
  const fields = statement.expression.properties;
  if (
    !fields.every(
      (field) => ts.isPropertyAssignment(field) && ts.isIdentifier(field.name),
    )
  )
    return false;
  const name = (binding.propertyName ?? binding.name).getText();
  const matches = fields.filter((field) => field.name.text === name);
  if (matches.length !== 1) return false;
  const value = matches[0].initializer;
  return (
    ts.isPropertyAccessExpression(value) &&
    value.name.text === "records" &&
    registered(fn, tableName(value), statement)
  );
}

function references(node) {
  if (typeof node === "string") return [node];
  if (inlineSelect(node)) return [];
  if (
    ts.isTaggedTemplateExpression(node) &&
    /^\s*sql\W+\s*\(values/i.test(node.getText())
  )
    return [];
  const decl = declaration(node);
  if (trackedField(decl)) return [];
  const target =
    decl && ts.isImportSpecifier(decl)
      ? checker.getAliasedSymbol(checker.getSymbolAtLocation(node))
          .declarations?.[0]
      : decl;
  const init = target?.initializer;
  if (
    init &&
    ts.isCallExpression(init) &&
    init.expression.name?.text === "as"
  ) {
    return owner(init) ? [] : fromTables(init).map(tableName);
  }
  if (derived(node)) return [];
  if (decl && ts.isParameter(decl)) {
    const index = decl.parent.parameters.indexOf(decl),
      calls = callers.get(decl.parent);
    if (calls?.length && calls.every((call) => derived(call.arguments[index])))
      return [];
  }
  return [tableName(node)];
}

function completion(node) {
  const operation = ts.findAncestor(
    node.parent,
    (n) =>
      ts.isAwaitExpression(n) ||
      ts.isFunctionLike(n) ||
      ts.isReturnStatement(n),
  );
  if (!operation || ts.isFunctionLike(operation))
    return operation?.body === node ? node : undefined;
  return operation;
}

function registerRead(call, fn) {
  const [table] = call.arguments;
  if (!table || !completion(call)) return;
  const register = (node, item, guard) =>
    add(registrations, owner(node), { node, table: tableName(item), guard });
  const map = fn?.parent;
  const list = map?.expression?.expression;
  if (
    map?.expression?.name?.text === "map" &&
    map.parent.expression?.getText() === "Promise.all" &&
    completion(map) &&
    ts.isArrayLiteralExpression(list) &&
    fn.parameters[0]?.name.getText() === table.getText()
  ) {
    for (const entry of list.elements) register(map, entry);
    return;
  }
  register(call, table);
  if (ts.isConditionalExpression(table))
    register(call, table.whenTrue, table.condition.getText());
  const loop = ts.findAncestor(call, ts.isForOfStatement);
  if (
    loop?.initializer.declarations?.[0].name.getText() === table.getText() &&
    ts.isArrayLiteralExpression(loop.expression)
  ) {
    for (const entry of loop.expression.elements) register(call, entry);
  }
}

function collectCall(node) {
  const fn = owner(node);
  const expr = node.expression;
  const name = expr.getText();
  if (name === "fetch") {
    fetches++;
    const [url, options] = node.arguments;
    const writes = /method:\s*["'](?:POST|PUT|PATCH|DELETE)["']/.test(
      options?.getText() ?? "",
    );
    if (writes || !url?.getText().includes("API_SERVICE_URL")) return;
    if (fn?.body?.getText().includes("responsePipe")) trackedInternalFetches++;
    else
      report(node, "raw API fetch requires the tracked responsePipe transport");
    return;
  }
  if (name === "trackRepositoryRead") return registerRead(node, fn);
  // Only a completed call on the same projection covers its records.
  if (
    ts.isPropertyAccessExpression(expr) &&
    expr.name.text === "track" &&
    completion(node)
  ) {
    const receiver = expr.expression;
    const loop = ts.findAncestor(node, ts.isForOfStatement);
    if (
      loop &&
      ts.isArrayLiteralExpression(loop.expression) &&
      declaration(receiver)?.parent === loop.initializer &&
      loop.statement.statements?.length === 1 &&
      loop.statement.statements[0] === completion(node).parent
    ) {
      for (const item of loop.expression.elements)
        add(registrations, fn, { node, table: tableName(item) + ".records" });
    } else
      add(registrations, fn, { node, table: tableName(receiver) + ".records" });
    return;
  }
  if (name === "trackLinkedIds" || name === "trackLinkedProjection") {
    const [, source, , , target] = node.arguments;
    queries.push({ node, fn, tables: [source] });
    if (completion(node))
      add(registrations, fn, {
        node,
        table:
          tableName(target) +
          (name === "trackLinkedProjection" ? ".records" : ""),
      });
    return;
  }
  if (ts.isPropertyAccessExpression(expr)) {
    const tables = sources(node);
    if (tables) queries.push({ node, fn, tables });
  }
  if (/^(this|super)\.trackRead$/.test(name) && completion(node)) {
    add(registrations, fn, { node, table: key(node, "Table") });
    add(registrations, fn, { node, table: "this.Table" });
  }
  const target = callee(node);
  if (!target?.body) return;
  add(callers, target, node);
  if (completion(node)) add(registrations, fn, { node, target });
}

// A foreign table can describe a relation endpoint. Queries and mutations
// must instead use the effective service of that endpoint.
function checkRepository(file) {
  const match =
    /^libs\/modules\/([^/]+\/(?:models|relations)\/[^/]+)\/backend\/app\/api\/src\/lib\/repository(?:\/|\.ts$)/.exec(
      file.fileName,
    );
  if (!match) return;
  const foreign = new Map();
  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      statement.importClause?.isTypeOnly
    )
      continue;
    const owner =
      /^@sps\/([^/]+\/(?:models|relations)\/[^/]+)\/backend\/repository\/database$/.exec(
        statement.moduleSpecifier.text,
      )?.[1];
    if (!owner || owner === match[1]) continue;
    for (const binding of statement.importClause?.namedBindings?.elements ??
      []) {
      if (
        !binding.isTypeOnly &&
        (binding.propertyName ?? binding.name).text === "Table"
      )
        foreign.set(binding.name.text, { binding, owner });
    }
  }
  if (!foreign.size) return;
  function check(node) {
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isIdentifier(node)) {
      const entry = foreign.get(node.text);
      if (!entry || declaration(node) !== entry.binding) return;
      const call = node.parent;
      if (
        ts.isCallExpression(call) &&
        call.expression.getText() === "registerRecordEndpoint" &&
        call.arguments[2] === node
      )
        return;
      report(
        node,
        "Repository uses another entity's table. Read or write through the effective service for " +
          entry.owner,
      );
      foreign.delete(node.text);
    }
    ts.forEachChild(node, check);
  }
  check(file);
}

function collect(node) {
  if (ts.isImportSpecifier(node)) {
    const module = ts.findAncestor(node, ts.isImportDeclaration).moduleSpecifier
      .text;
    const id = module + "#" + (node.propertyName ?? node.name).text;
    imports.get(node.getSourceFile()).set(node.name.text, id);
  }
  if (ts.isCallExpression(node)) collectCall(node);
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    node.left.name?.text === "complete" &&
    node.right.kind === ts.SyntaxKind.FalseKeyword &&
    declaration(node.left.expression)?.initializer?.getText() ===
      "consistencyContext.getStore()"
  )
    add(registrations, owner(node), { node, skip: true });
  ts.forEachChild(node, collect);
}

// A guarded registration must dominate its local read. Recognize the common
// if (id) ... followed by id && query or id ? query : ... patterns.
function guards(node) {
  const conditions = [];
  for (
    let parent = node.parent;
    parent && !ts.isFunctionLike(parent);
    node = parent, parent = parent.parent
  ) {
    if (ts.isIfStatement(parent) && node !== parent.expression)
      conditions.push(
        (node === parent.thenStatement ? "" : "!") +
          parent.expression.getText(),
      );
    if (ts.isConditionalExpression(parent) && node !== parent.condition)
      conditions.push(
        (node === parent.whenTrue ? "" : "!") + parent.condition.getText(),
      );
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      node === parent.right
    )
      conditions.push(parent.left.getText());
  }
  return conditions;
}

function registered(fn, source, read, seen = new Set()) {
  if (!fn || seen.has(fn)) return false;
  seen.add(fn);
  return registrations.get(fn)?.some(({ node, table, target, skip, guard }) => {
    if (read && (completion(node) ?? node).end > read.pos) return false;
    if (read && !skip) {
      const conditions = guards(read);
      if (guard && !conditions.includes(guard)) return false;
      if (
        guards(node).some(
          (condition) =>
            condition !== "consistencyContext.getStore()?.complete" &&
            !conditions.includes(condition),
        )
      )
        return false;
    }
    if ((skip && !source) || (table && (!source || source === table)))
      return true;
    if (target) return registered(target, source, undefined, new Set(seen));
    return false;
  });
}

// A local SQL builder can be used from several readers. Each call site must
// have the dependency. A registration in a sibling callback is not inherited.
function covered(fn, source, read, seen = new Set()) {
  if (!fn || seen.has(fn)) return false;
  seen.add(fn);
  if (registered(fn, source, read)) return true;
  if (ts.isGetAccessorDeclaration(fn) && fn.name.getText() === "readScope") {
    return registered(
      fn.parent.members.find((m) => m.name?.getText() === "trackRead"),
      source,
    );
  }
  const property = ts.findAncestor(read, ts.isPropertyAssignment);
  if (property?.name.getText() === "condition") {
    const tracker = property.parent.properties.find(
      (p) => p.name?.getText() === "track",
    )?.initializer;
    if (registered(tracker, source)) return true;
  }
  const parents = callers.get(fn);
  if (parents?.length)
    return parents.every((call) =>
      covered(owner(call), source, call, new Set(seen)),
    );
  return covered(owner(fn), source, fn, seen);
}

for (const file of program.getSourceFiles()) {
  if (!candidates.has(file.fileName)) continue;
  imports.set(file, new Map());
  checkRepository(file);
  collect(file);
}
for (const { node, fn, tables } of queries) {
  const missing = new Set();
  for (const entry of tables.length ? tables : [undefined]) {
    const init =
      entry && typeof entry !== "string"
        ? declaration(entry)?.initializer
        : null;
    if (
      init &&
      ts.isConditionalExpression(init) &&
      [init.whenTrue, init.whenFalse].every((v) =>
        covered(fn, tableName(v), node),
      )
    )
      continue;
    for (const t of entry ? references(entry) : [undefined]) {
      if (!covered(fn, t, node)) {
        const local = Array.from(imports.get(node.getSourceFile())).find(
          ([, id]) => id === t,
        );
        missing.add(local?.[0] ?? t ?? "dynamic SQL");
      }
    }
  }
  if (missing.size)
    report(
      node,
      "SQL read requires trackRepositoryRead for " + [...missing].join(", "),
    );
}
const reads = queries.length;
if (findings.length) {
  console.error(findings.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `Consistency inventory: ${reads} SQL reads have adapters; ${fetches} raw fetch calls, ${trackedInternalFetches} explicit API-origin reads use responsePipe. Dynamic/external targets still require caller review.`,
  );
