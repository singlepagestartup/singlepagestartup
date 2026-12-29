import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

function field(object, name) {
  if (!object || !ts.isObjectLiteralExpression(object)) return;
  const entry = object.properties.find((item) => item.name?.text === name);
  if (entry && ts.isPropertyAssignment(entry)) return entry.initializer;
}

function literal(value) {
  if (value && ts.isStringLiteralLike(value)) return value.text;
}

function singleId(input) {
  const filters = field(field(input, "params"), "filters");
  const and = field(filters, "and");
  if (
    filters?.properties?.length !== 1 ||
    !and ||
    !ts.isArrayLiteralExpression(and) ||
    and.elements.length !== 1
  )
    return false;
  const [filter] = and.elements;
  return (
    literal(field(filter, "column")) === "id" &&
    literal(field(filter, "method")) === "eq" &&
    !!field(filter, "value")
  );
}

function attribute(node, name) {
  const value = node.attributes.properties.find(
    (entry) => entry.name?.text === name,
  )?.initializer;
  return value && ts.isJsxExpression(value) ? value.expression : value;
}

function pathId(method, key) {
  // A filter for another entity (for example customerId on a store's orders)
  // is valid. Only consider segments explicitly named by FindById.
  if (!key.endsWith("Id")) return false;
  if (key === "id") return method.startsWith("findById");
  const entity = key.slice(0, -2).split("Module").at(-1);
  return (
    !!entity && method.toLowerCase().includes(entity.toLowerCase() + "findbyid")
  );
}

export function inspectReads(filename, source) {
  const findings = [];
  if (!/\bfind\b|findById/i.test(source)) return findings;
  if (!/\bcolumn\b/.test(source) && !/findById/i.test(source)) return findings;
  const file = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  function report(node, reason) {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
    findings.push({ filename, line: line + 1, reason });
  }
  function visit(node) {
    let name, input;
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      name = node.expression.name.text;
      input = node.arguments[0];
    } else if (
      ts.isJsxOpeningElement(node) ||
      ts.isJsxSelfClosingElement(node)
    ) {
      name = literal(attribute(node, "variant"));
      input = attribute(node, "apiProps");
    }
    if (input && name === "find" && singleId(input))
      report(node, "find uses one id equality filter");
    if (input && name && /findById/i.test(name)) {
      for (const container of ["params", "data"]) {
        const nested = field(input, container);
        if (!nested || !ts.isObjectLiteralExpression(nested)) continue;
        for (const entry of nested.properties) {
          const key = entry.name?.text;
          if (key && pathId(name, key))
            report(
              entry,
              name + " places a possible path ID in " + container + "." + key,
            );
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return findings;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  const files = args.length
    ? args
    : execFileSync(
        "git",
        [
          "ls-files",
          "-z",
          "--cached",
          "--others",
          "--exclude-standard",
          "--",
          "apps",
          "libs",
          "tools",
        ],
        {
          encoding: "utf8",
          maxBuffer: 64 * 1024 * 1024,
        },
      ).split("\0");
  let count = 0;
  for (const name of files) {
    if (
      !/\.tsx?$/.test(name) ||
      /\.(spec|test)\.|\/(?:specs|__tests__|migrations)\//.test(name) ||
      !existsSync(name)
    )
      continue;
    for (const finding of inspectReads(name, readFileSync(name, "utf8"))) {
      console.log(name + ":" + finding.line + " " + finding.reason);
      count++;
    }
  }
  console.log(count + " SDK read candidates for manual review");
}
