/** Compare the discovered catalog with one-tool-per-method prototypes, offline. */
import { getEncoding } from "js-tiktoken";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpServer } from "../../apps/mcp/actions";
import { listContentEntityRefs } from "../../apps/mcp/lib/content-management/registry";
import { sdkSignatures } from "../../apps/mcp/lib/content-management/sdk-signatures";

const encoder = getEncoding("o200k_base");
const tokens = (value: unknown) =>
  encoder.encode(JSON.stringify(value), [], []).length;
const client = new Client({ name: "schema-size", version: "1" });
const server = createMcpServer();
const [reader, writer] = InMemoryTransport.createLinkedPair();

async function measure(
  label: string,
  instance: McpServer,
  names: readonly string[] = [],
) {
  // Keep the prototype conservative. Nested object fields, usage examples
  // and detailed permissions would make individual schemas larger.
  for (const name of names) {
    const { props: fields, description } =
      sdkSignatures[name] ?? sdkSignatures["*." + name.split(".")[2]];
    const inputSchema: Record<string, z.ZodType> = {};
    for (const [field, type] of Object.entries(fields)) {
      const key = field.replace(/\?$/, "");
      if (key === "id" && name.startsWith("rbac.subject.")) continue;
      const schema =
        type === "string"
          ? z.string()
          : type === "number"
            ? z.number()
            : type === "boolean"
              ? z.boolean()
              : type.startsWith("Array<")
                ? z.array(z.unknown())
                : z.record(z.string(), z.unknown());
      inputSchema[key] = field.endsWith("?") ? schema.optional() : schema;
    }
    instance.registerTool(
      name,
      {
        description,
        inputSchema,
      },
      async () => ({ content: [] }),
    );
  }
  const probe = new Client({ name: "prototype", version: "1" });
  const [input, output] = InMemoryTransport.createLinkedPair();
  try {
    await instance.connect(output);
    await probe.connect(input);
    const { tools } = await probe.listTools();
    console.log(label, summary(tools));
  } finally {
    await probe.close();
    await instance.close();
  }
}
interface IDefinition {
  name: string;
  description?: string;
  inputSchema: unknown;
}
function summary(tools: IDefinition[]) {
  const functions = tools.map((t) => ({
    type: "function",
    name: t.name.replaceAll(".", "_"),
    description: t.description,
    parameters: t.inputSchema,
  }));
  return {
    tools: tools.length,
    tokens: tokens(functions),
    longerThan64: tools.filter((t) => t.name.length > 64).length,
  };
}

try {
  await server.connect(writer);
  await client.connect(reader);
  const { tools } = await client.listTools();
  console.log("Current catalog", summary(tools));
  console.log(
    "SDK adapter only",
    summary(tools.filter((t) => ["sdk-methods", "sdk-call"].includes(t.name))),
  );
  for (const query of [
    "article",
    "rbac.subject.articleWorkspace",
    "rbac.subject.createArticle",
    "rbac.subject.updateArticle",
  ]) {
    const { content } = await client.callTool({
      name: "sdk-methods",
      arguments: { query },
    });
    if (!Array.isArray(content) || content[0]?.type !== "text")
      throw new Error("Missing SDK response");
    console.log(query, tokens(JSON.parse(content[0].text)), "response tokens");
  }
} finally {
  await client.close();
  await server.close();
}

const shared = Object.keys(sdkSignatures).filter((name) =>
  name.startsWith("*."),
);
const custom = Object.keys(sdkSignatures).filter(
  (name) => !name.startsWith("*."),
);
const all = new Set(custom);
for (const { key } of listContentEntityRefs())
  for (const name of shared) all.add(key + name.slice(1));
for (const [label, names] of [
  [
    "Subject article methods",
    custom.filter(
      (name) => name.startsWith("rbac.subject.") && /article/i.test(name),
    ),
  ],
  ["Methods beyond the shared factory", custom],
  ["All methods", [...all]],
] as const)
  await measure(
    label,
    new McpServer({ name: "named-methods", version: "1" }),
    names,
  );
