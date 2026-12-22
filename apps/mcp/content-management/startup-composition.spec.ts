/**
 * BDD Suite: Startup composition through MCP protocol
 * Given a project adds and explicitly replaces definitions in a Singlepage catalog
 * When an MCP client connects to either framework version
 * Then it can discover and use the project's definitions and every inherited operation
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "../actions";
import { composeMcpCatalog, defineResource, defineTool } from "./registrations";
import { singlepage } from "./singlepage";
import {
  projectGuideResource,
  projectGuideTool,
} from "./singlepage/guidance/project-guide";
import {
  baseCatalogV1,
  baseCatalogV2,
  counter,
  fixtureStartup,
  neighbor,
} from "./fixtures/definitions";
import { PROJECT_GUIDE } from "../lib/guidance";
import { okEnvelope, okResponse } from "../lib/content-management/response";

jest.mock("./startup", () => ({ startup: {} }));

async function connect(catalog: ReturnType<typeof composeMcpCatalog>) {
  const server = createMcpServer(catalog);
  const client = new Client({ name: "startup-fixture", version: "1.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

async function call(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
) {
  const result = CallToolResultSchema.parse(
    await client.callTool({ name, arguments: args }),
  );
  expect(result.isError).not.toBe(true);
  const content = result.content[0];
  if (content.type !== "text") throw new Error("Expected text result");
  return JSON.parse(content.text);
}

async function readText(client: Client, uri: string) {
  const content = (await client.readResource({ uri })).contents[0];
  if (!("text" in content)) throw new Error("Expected text resource");
  return content.text;
}

describe("Startup MCP protocol composition", () => {
  it("automatically inherits new framework operations while retaining the same project's overrides", async () => {
    for (const [source, hasLaterTool] of [
      [baseCatalogV1, false],
      [baseCatalogV2, true],
    ] as const) {
      const { client, close } = await connect(
        composeMcpCatalog(source, fixtureStartup),
      );
      try {
        expect(client.getInstructions()?.split("\n").filter(Boolean)).toEqual([
          "Singlepage fixture instructions",
          "Startup fixture instructions",
        ]);
        const { tools } = await client.listTools();
        expect(tools.map(({ name }) => name).sort()).toEqual(
          [
            "fixture-lookup",
            "fixture-neighbor",
            "fixture-echo",
            "fixture-counter",
            ...(hasLaterTool ? ["fixture-later"] : []),
          ].sort(),
        );
        const lookup = tools.find(({ name }) => name === "fixture-lookup")!;
        expect(lookup.description).toBe("Look up a fixture by slug");
        expect(lookup.inputSchema.required).toEqual(["slug"]);
        expect(lookup.inputSchema.properties).not.toHaveProperty("id");
        expect(
          await call(client, lookup.name, { slug: "first" }),
        ).toMatchObject({
          ok: true,
          data: { id: "first", source: "singlepage" },
        });
        const rejected = await client
          .callTool({ name: lookup.name, arguments: { id: "old-input" } })
          .then(
            (result) => result.isError === true,
            () => true,
          );
        expect(rejected).toBe(true);

        const inherited = tools.find(
          ({ name }) => name === "fixture-neighbor",
        )!;
        expect(inherited.description).toBe("Read a neighboring fixture");
        expect(inherited.inputSchema.required).toEqual(["value"]);
        expect(
          await call(client, inherited.name, { value: "inherited" }),
        ).toMatchObject({
          data: "inherited",
        });
        expect(
          await call(client, "fixture-echo", { value: "added" }),
        ).toMatchObject({
          data: "added",
        });
        if (hasLaterTool) {
          expect(
            await call(client, "fixture-later", { name: "new" }),
          ).toMatchObject({
            data: "new",
          });
        }
      } finally {
        await close();
      }
    }
  });

  it("replaces only the description while using the typed inherited schema and handler", async () => {
    const { client, close } = await connect(
      composeMcpCatalog(baseCatalogV1, {
        override: [
          defineTool(
            neighbor.name,
            { ...neighbor.config, description: "Startup neighboring fixture" },
            neighbor.handler,
          ),
        ],
      }),
    );
    try {
      const { tools } = await client.listTools();
      const replaced = tools.find(({ name }) => name === neighbor.name)!;
      expect(replaced.description).toBe("Startup neighboring fixture");
      expect(replaced.inputSchema.required).toEqual(["value"]);
      expect(
        await call(client, replaced.name, { value: "inherited" }),
      ).toMatchObject({
        data: "inherited",
      });
    } finally {
      await close();
    }
  });

  it("discovers and invokes added and replaced resources and prompts, including completions", async () => {
    const { client, close } = await connect(
      composeMcpCatalog(baseCatalogV1, fixtureStartup),
    );
    try {
      expect(client.getServerCapabilities()?.completions).toBeDefined();
      const { resources } = await client.listResources();
      expect(resources.map(({ name, uri }) => [name, uri])).toEqual([
        ["fixture-lookup", "fixture://project/lookup"],
        ["fixture-added", "fixture://project/added"],
      ]);
      expect(await readText(client, "fixture://project/lookup")).toBe(
        "startup resource",
      );
      expect(await readText(client, "fixture://project/added")).toBe(
        "added resource",
      );

      const { prompts } = await client.listPrompts();
      expect(prompts.map(({ name }) => name)).toEqual([
        "fixture-lookup",
        "fixture-added",
      ]);
      expect(
        (
          await client.getPrompt({
            name: "fixture-lookup",
            arguments: { task: "task" },
          })
        ).messages,
      ).toEqual([
        { role: "user", content: { type: "text", text: "Startup task" } },
      ]);
      expect(
        (
          await client.getPrompt({
            name: "fixture-added",
            arguments: { name: "alpha" },
          })
        ).messages,
      ).toEqual([
        { role: "user", content: { type: "text", text: "Added alpha" } },
      ]);
      const { resourceTemplates } = await client.listResourceTemplates();
      expect(resourceTemplates).toMatchObject([
        { name: "fixture-template", uriTemplate: "fixture://entries/{name}" },
      ]);
      expect(await readText(client, "fixture://entries/alpha")).toBe(
        "Entry alpha",
      );
      const argument = { name: "name", value: "al" };
      expect(
        (
          await client.complete({
            ref: { type: "ref/prompt", name: "fixture-added" },
            argument,
          })
        ).completion.values,
      ).toEqual(["alpha", "alpine"]);
      expect(
        (
          await client.complete({
            ref: { type: "ref/resource", uri: "fixture://entries/{name}" },
            argument,
          })
        ).completion.values,
      ).toEqual(["alpha", "alpine"]);
    } finally {
      await close();
    }
  });

  it("keeps the overridden guide consistent across its public channels and retains inherited prompt references", async () => {
    const guide = {
      ...PROJECT_GUIDE,
      project: { ...PROJECT_GUIDE.project, purpose: "Startup fixture project" },
    };
    const { client, close } = await connect(
      composeMcpCatalog(singlepage, {
        override: [
          defineTool(projectGuideTool.name, projectGuideTool.config, () =>
            okResponse(projectGuideTool.name, guide),
          ),
          defineResource(
            projectGuideResource.name,
            projectGuideResource.uri,
            projectGuideResource.config,
            (uri) => ({
              contents: [
                {
                  uri: uri.href,
                  mimeType: "application/json",
                  text: JSON.stringify(
                    okEnvelope(projectGuideResource.name, guide),
                  ),
                },
              ],
            }),
          ),
        ],
      }),
    );
    try {
      const result = await call(client, "project-guide");
      expect(result.data.project.purpose).toBe(guide.project.purpose);
      expect(
        JSON.parse(await readText(client, projectGuideResource.uri)),
      ).toEqual(result);
      const prompt = await client.getPrompt({
        name: "solve-singlepagestartup-task",
        arguments: { task: "Fixture task" },
      });
      expect(prompt.messages[0].content).toMatchObject({
        type: "text",
        text: expect.stringContaining("project-guide"),
      });
    } finally {
      await close();
    }
  });

  it("creates independent state on two servers sharing an effective catalog", async () => {
    const catalog = composeMcpCatalog(
      {
        ...baseCatalogV1,
        definitions: [...baseCatalogV1.definitions, counter],
      },
      {
        override: [
          defineTool(
            counter.name,
            { ...counter.config, description: "Startup instance counter" },
            counter.handler,
          ),
        ],
      },
    );
    const first = await connect(catalog);
    const second = await connect(catalog);
    let firstClosed = false;
    try {
      expect(
        (await first.client.listTools()).tools.find(
          ({ name }) => name === counter.name,
        )?.description,
      ).toBe("Startup instance counter");
      expect(await call(first.client, "fixture-counter")).toMatchObject({
        data: 1,
      });
      expect(await call(first.client, "fixture-counter")).toMatchObject({
        data: 2,
      });
      expect(await call(second.client, "fixture-counter")).toMatchObject({
        data: 1,
      });
      await first.close();
      firstClosed = true;
      expect(await call(second.client, "fixture-counter")).toMatchObject({
        data: 2,
      });
    } finally {
      if (!firstClosed) await first.close();
      await second.close();
    }
  });
});
