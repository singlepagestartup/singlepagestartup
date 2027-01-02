/** Build the MCP argument index from the effective server SDK, including Startup. */
import ts from "typescript";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { listContentEntityRefs } from "../../apps/mcp/lib/content-management/registry";

const config = ts.readConfigFile("tsconfig.base.json", ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  process.cwd(),
);
const refs = listContentEntityRefs().map((ref) => ({
  ...ref,
  entry: path.resolve(
    ref.serverImportPath.replace("@sps/", "libs/modules/"),
    "index.ts",
  ),
}));
const program = ts.createProgram(
  refs.map((ref) => ref.entry),
  { ...options, noEmit: true },
);
const checker = program.getTypeChecker();
const internal = new Set([
  "host",
  "options",
  "tag",
  "revalidate",
  "catchErrors",
  "request",
  "signal",
  "onUnauthorized",
  "onCollectionRead",
  "silentErrorStatuses",
  "browserSession",
  "authorization",
  "accessToken",
  "secret",
]);

function describe(
  type: ts.Type,
  files: Set<string>,
  field: string,
  depth = 0,
): string {
  const name = type.getSymbol()?.name;
  if (name === "File" || name === "Blob") {
    files.add(field);
    return name;
  }
  if (name === "Date" || name === "FormData") return name;
  if (depth > 4) return "object";
  if (type.isUnion()) {
    const choices = type.types.filter(
      (t) => !(t.flags & ts.TypeFlags.Undefined),
    );
    if (
      choices.length === 2 &&
      choices.every((t) => t.flags & ts.TypeFlags.BooleanLiteral)
    )
      return "boolean";
    return choices.map((t) => describe(t, files, field, depth)).join(" | ");
  }
  if (checker.isArrayType(type)) {
    const item = checker.getIndexTypeOfType(type, ts.IndexKind.Number);
    return item
      ? "Array<" + describe(item, files, field + ".*", depth + 1) + ">"
      : "array";
  }
  if (type.flags & ts.TypeFlags.Object || type.isIntersection()) {
    if (type.getStringIndexType())
      return (
        "Record<string, " +
        describe(type.getStringIndexType()!, files, field, depth + 1) +
        ">"
      );
    const fields = type.getProperties();
    if (depth >= 4 || fields.length > 35)
      return (
        type.aliasSymbol?.name || (name?.startsWith("I") ? name : "object")
      );
    if (fields.length)
      return (
        "{ " +
        fields
          .map(
            (p) =>
              fieldName(p) +
              ": " +
              describe(
                checker.getTypeOfSymbol(p),
                files,
                field + "." + p.name,
                depth + 1,
              ),
          )
          .join("; ") +
        " }"
      );
    return "object";
  }
  return checker.typeToString(type);
}

function fieldName(field: ts.Symbol) {
  return field.name + (field.flags & ts.SymbolFlags.Optional ? "?" : "");
}

interface ISdkEntry {
  readOnly?: boolean;
  description: string;
  props: Record<string, string>;
}

// Read the public registration so aliases of a shared function can describe
// their own result, such as a transaction receipt instead of a generic row.
function methodMetadata(property: ts.Symbol, key: string) {
  const declaration = property.valueDeclaration ?? property.declarations?.[0];
  if (!declaration) throw new Error("Missing SDK declaration for " + key);
  const tags = ts
    .getJSDocTags(declaration)
    .filter((t) => t.tagName.text === "summary");
  const summary = ts
    .getTextOfJSDocComment(tags[0]?.comment)
    ?.replace(/\s+/g, " ")
    .trim();
  if (
    tags.length !== 1 ||
    !summary ||
    /^(todo|tbd|fixme)\b/i.test(summary) ||
    summary === property.name
  ) {
    const source = declaration.getSourceFile();
    const { line } = source.getLineAndCharacterOfPosition(
      declaration.getStart(),
    );
    throw new Error(
      path.relative(process.cwd(), source.fileName) +
        ":" +
        (line + 1) +
        " — add one JSDoc @summary describing what " +
        key +
        " does and when to use it.",
    );
  }
  const readOnly = ts
    .getJSDocTags(declaration)
    .some((tag) => tag.tagName.text === "mcpReadOnly");
  return { description: summary, ...(readOnly && { readOnly }) };
}

const methods: Record<string, ISdkEntry> = {};
const filePaths: Record<string, string[]> = {};
for (const ref of refs) {
  const source = program.getSourceFile(ref.entry);
  const module = source && checker.getSymbolAtLocation(source);
  const api =
    module && checker.getExportsOfModule(module).find((s) => s.name === "api");
  if (!api) throw new Error("Missing public server SDK for " + ref.key);
  for (const property of checker.getTypeOfSymbol(api).getProperties()) {
    const signature = checker.getTypeOfSymbol(property).getCallSignatures()[0];
    if (!signature) continue;
    const name = property.name;
    const factory = property.valueDeclaration
      ?.getSourceFile()
      .fileName.endsWith(
        "/shared/frontend/server/api/src/lib/factory/index.ts",
      );
    const shared =
      factory &&
      [
        "findById",
        "find",
        "count",
        "create",
        "update",
        "findOrCreate",
        "bulkCreate",
        "bulkUpdate",
        "delete",
        "restore",
        "destroy",
      ].includes(name);
    const key = (shared ? "*" : ref.key) + "." + name;
    if (Object.hasOwn(methods, key)) continue;
    const props = signature.parameters[0];
    if (!props) throw new Error("Inspect server SDK signature: " + key);
    const type = checker.getNonNullableType(checker.getTypeOfSymbol(props));
    const args: Record<string, string> = {};
    const files = new Set<string>();
    if (type.flags & ts.TypeFlags.String) args[props.name] = "string";
    else
      for (const field of type.getProperties()) {
        if (internal.has(field.name)) continue;
        const value = checker.getTypeOfSymbol(field);
        if (value.flags & ts.TypeFlags.Undefined) continue;
        args[fieldName(field)] = describe(value, files, field.name);
      }
    methods[key] = { ...methodMetadata(property, key), props: args };
    if (files.size) filePaths[key] = [...files];
  }
}
const target = "apps/mcp/lib/content-management/sdk-signatures.ts";
const lines = Object.keys(methods)
  .sort()
  .map(
    (key) =>
      "  " + JSON.stringify(key) + ": " + JSON.stringify(methods[key]) + ",",
  );
const output = [
  "// Generated by npm run mcp:sdk:generate from the public server SDK entry points.",
  "// A question mark marks an optional argument. Connection fields stay in the transport.",
  "// prettier-ignore",
  "export const sdkSignatures: Record<string, { description: string; readOnly?: boolean; props: Record<string, string> }> = {",
  ...lines,
  "};",
  "",
  "// Asterisk segments select array items in File and Blob arguments.",
  "// prettier-ignore",
  "export const sdkFilePaths: Record<string, string[]> = " +
    JSON.stringify(filePaths, null, 2) +
    ";",
  "",
].join("\n");
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== output)
    throw new Error("Run npm run mcp:sdk:generate and review the SDK changes");
  const shared = Object.keys(methods)
    .filter((key) => key.startsWith("*."))
    .map((key) => key.slice(2));
  let count = 0;
  for (const ref of refs) {
    const { api } = await import(ref.serverImportPath);
    const actual = Object.keys(api)
      .filter((key) => typeof api[key] === "function")
      .sort();
    const expected = new Set(shared);
    for (const key of Object.keys(methods)) {
      if (key.startsWith(ref.key + "."))
        expected.add(key.slice(ref.key.length + 1));
    }
    if (JSON.stringify([...expected].sort()) !== JSON.stringify(actual))
      throw new Error("SDK exports differ from the index for " + ref.key);
    count += actual.length;
  }
  console.log(
    "Verified " + count + " methods in " + refs.length + " public server SDKs.",
  );
} else writeFileSync(target, output);
