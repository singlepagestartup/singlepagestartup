/**
 * BDD Suite: MCP project guidance delivery
 * Given an AI client connects to the SinglePageStartup MCP server
 * When initialization and capability discovery complete
 * Then the client receives server instructions and can read project guidance through standard MCP surfaces
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "./actions";
import { composeMcpCatalog } from "./content-management/registrations";
import { singlepage } from "./content-management/singlepage";
import {
  CONTENT_OPERATIONS_GUIDE_RESOURCE_URI,
  PROJECT_GUIDE_RESOURCE_URI,
} from "./lib/guidance";

jest.mock("./content-management/startup", () => ({ startup: {} }));

const baseline = composeMcpCatalog(singlepage, {});

describe("MCP project guidance delivery", () => {
  /**
   * BDD Scenario: Guidance reaches a newly connected AI client
   * Given a client supports MCP instructions, tools, resources, and prompts
   * When it connects and discovers the SinglePageStartup server
   * Then every guidance channel exposes the project model and safe mutation workflow
   */
  it("delivers project guidance through initialization and capabilities", async () => {
    const server = createMcpServer(baseline);
    const client = new Client({
      name: "guidance-test-client",
      version: "1.0.0",
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);
    await client.connect(clientTransport);

    try {
      expect(client.getInstructions()).toContain(
        "SinglePageStartup runtime content and data MCP",
      );
      expect(client.getInstructions()).toContain(
        "READ -> IMPACT CHECK -> DRY-RUN -> COMMIT",
      );
      expect(client.getInstructions()).toContain("same connector");
      expect(client.getInstructions()).toContain("UNKNOWN");

      const [tools, resources, prompts] = await Promise.all([
        client.listTools(),
        client.listResources(),
        client.listPrompts(),
      ]);

      expect(tools.tools.map(({ name }) => name)).toEqual([
        "ecommerce-offer-create",
        "ecommerce-catalogue-attribute-set",
        "project-guide",
        "content-operations-guide",
        "module-list",
        "sdk-methods",
        "sdk-call",
        "model-schema",
        "relation-schema",
        "model-record-count",
        "model-record-find",
        "model-record-get",
        "model-record-create",
        "model-record-update",
        "model-record-delete-preview",
        "model-record-delete-apply",
        "model-record-restore",
        "model-record-destroy-preview",
        "model-record-destroy-apply",
        "relation-record-count",
        "relation-record-find",
        "relation-record-get",
        "relation-record-create",
        "relation-record-update",
        "relation-record-delete-preview",
        "relation-record-delete-apply",
        "relation-record-restore",
        "relation-record-destroy-preview",
        "relation-record-destroy-apply",
        "page-preview",
      ]);
      expect(resources.resources.map(({ name, uri }) => [name, uri])).toEqual([
        ["project-guide", PROJECT_GUIDE_RESOURCE_URI],
        ["content-operations-guide", CONTENT_OPERATIONS_GUIDE_RESOURCE_URI],
        ["module-list", "singlepagestartup://modules"],
      ]);
      expect(prompts.prompts.map(({ name }) => name)).toEqual([
        "solve-singlepagestartup-task",
      ]);
      expect(
        tools.tools.find(({ name }) => name === "model-record-find")
          ?.inputSchema.properties,
      ).toMatchObject({
        module: { type: "string" },
        model: { type: "string" },
        limit: { default: 25, maximum: 100 },
        fields: { type: "array" },
      });
      expect(
        tools.tools.find(({ name }) => name === "model-record-create")
          ?.inputSchema.properties,
      ).toMatchObject({
        dryRun: { default: true },
      });
      for (const kind of ["model", "relation"]) {
        const tool = (operation: string) =>
          tools.tools.find(
            (entry) => entry.name === `${kind}-record-${operation}`,
          )!;
        for (const operation of ["find", "get", "count"]) {
          expect(tool(operation).inputSchema.properties?.deleted).toMatchObject(
            { const: "only" },
          );
        }
        expect(tool("destroy-preview").annotations?.readOnlyHint).toBe(true);
        expect(tool("restore").inputSchema.required).toEqual(
          expect.arrayContaining(["module", kind, "id", "deletedAt"]),
        );
        expect(tool("destroy-apply").inputSchema.required).toEqual(
          expect.arrayContaining([
            "module",
            kind,
            "id",
            "deletedAt",
            "confirmationToken",
            "confirm",
          ]),
        );
      }
      const mutations = new Set([
        "sdk-call",
        "ecommerce-offer-create",
        "ecommerce-catalogue-attribute-set",
        "model-record-create",
        "model-record-update",
        "model-record-delete-apply",
        "model-record-restore",
        "model-record-destroy-apply",
        "relation-record-create",
        "relation-record-update",
        "relation-record-delete-apply",
        "relation-record-restore",
        "relation-record-destroy-apply",
      ]);
      for (const { name, annotations } of tools.tools) {
        expect(annotations).toEqual({
          readOnlyHint: !mutations.has(name),
          destructiveHint: mutations.has(name),
          openWorldHint: mutations.has(name),
        });
      }

      const prompt = await client.getPrompt({
        name: "solve-singlepagestartup-task",
        arguments: { task: "Change a record" },
      });
      expect(prompt.messages[0].content).toMatchObject({
        type: "text",
        text: expect.stringContaining("Change a record"),
      });

      const projectGuideResource = await client.readResource({
        uri: PROJECT_GUIDE_RESOURCE_URI,
      });
      const guideContent = projectGuideResource.contents[0];
      if (!guideContent || !("text" in guideContent)) {
        throw new Error("Expected project-guide text resource");
      }
      const projectGuidePayload = JSON.parse(guideContent.text);

      expect(projectGuidePayload.data).toEqual(
        expect.objectContaining({
          project: expect.objectContaining({
            name: "SinglePageStartup",
          }),
          architecture: expect.any(Object),
          contentComposition: expect.any(Object),
          taskRoutes: expect.any(Array),
          nonNegotiableRules: expect.any(Array),
        }),
      );
      const projectGuideTool = CallToolResultSchema.parse(
        await client.callTool({ name: "project-guide", arguments: {} }),
      ).content[0];
      if (projectGuideTool.type !== "text") {
        throw new Error("Expected project-guide text response");
      }
      expect(JSON.parse(projectGuideTool.text)).toEqual(projectGuidePayload);

      const guideToolResponse = await client.callTool({
        name: "content-operations-guide",
        arguments: {},
      });
      const parsedGuideToolResponse =
        CallToolResultSchema.parse(guideToolResponse);
      const guideToolContent = parsedGuideToolResponse.content[0];

      expect(guideToolContent.type).toBe("text");

      if (guideToolContent.type !== "text") {
        throw new Error("Expected content-operations-guide text response");
      }

      const operationsGuidePayload = JSON.parse(guideToolContent.text);

      expect(operationsGuidePayload.data.protocol).toEqual([
        "READ",
        "IMPACT CHECK",
        "DRY-RUN",
        "COMMIT",
        "READ-BACK",
        "COMPARE",
      ]);
      expect(operationsGuidePayload.data.connectorInvariant).toContain(
        "same MCP connector",
      );
      expect(operationsGuidePayload.data.ambiguityRule).toContain("UNKNOWN");
      const operationsGuide = await client.readResource({
        uri: CONTENT_OPERATIONS_GUIDE_RESOURCE_URI,
      });
      const operationsGuideResource = operationsGuide.contents[0];
      if (!operationsGuideResource || !("text" in operationsGuideResource)) {
        throw new Error("Expected content-operations-guide text resource");
      }
      expect(JSON.parse(operationsGuideResource.text)).toEqual(
        operationsGuidePayload,
      );
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("rejects oversized tool arguments before validation and keeps the session usable", async () => {
    const server = createMcpServer(baseline);
    const client = new Client({ name: "input-limit-test", version: "1.0.0" });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    try {
      const rejected = await client.callTool({
        name: "content-operations-guide",
        arguments: { items: Array(10_001).fill(null) },
      });
      expect(rejected.isError).toBe(true);
      expect(rejected.content).toEqual([
        expect.objectContaining({
          text: expect.stringContaining("10000 elements"),
        }),
      ]);

      const accepted = await client.callTool({
        name: "content-operations-guide",
        arguments: {},
      });
      expect(accepted.isError).not.toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
