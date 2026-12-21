import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { completable } from "@modelcontextprotocol/sdk/server/completable.js";
import { z } from "zod";
import {
  composeMcpCatalog,
  definePrompt,
  defineResource,
  defineResourceTemplate,
  defineTool,
} from "./registrations";
import type { IMcpDefinition, IMcpStartup } from "./types";

function tool(name: string) {
  return defineTool(name, { description: name }, () => ({
    content: [{ type: "text", text: name }],
  }));
}

function prompt(name: string) {
  return definePrompt(name, {}, () => ({
    messages: [{ role: "user", content: { type: "text", text: name } }],
  }));
}

function resource(name: string, uri: string) {
  return defineResource(name, uri, {}, (resolved) => ({
    contents: [{ uri: resolved.href, text: name }],
  }));
}

function template(name: string, uriTemplate: string) {
  return defineResourceTemplate(
    name,
    new ResourceTemplate(uriTemplate, { list: undefined }),
    {},
    (uri) => ({ contents: [{ uri: uri.href, text: name }] }),
  );
}

/** Given base definitions and optional Startup changes, the catalog is ready
 * for a server to register only after the complete configuration is validated.
 */
describe("MCP registration composition", () => {
  const lookup = defineTool(
    "lookup",
    { inputSchema: { id: z.string() } },
    ({ id }) => ({ content: [{ type: "text", text: id }] }),
  );
  const guide = resource("lookup", "https://example.test/guide");
  const task = prompt("lookup");
  const retained = tool("retained");
  const base = {
    definitions: [lookup, guide, task, retained],
    instructions: "Base instructions.\nExisting line.",
  };

  it("inherits the empty Startup exactly and retains the position of overrides", () => {
    const empty = composeMcpCatalog(base);
    expect(empty.definitions).toEqual(base.definitions);
    expect(empty.instructions).toBe(base.instructions);
    expect(empty.capabilities).toEqual({
      tools: true,
      resources: true,
      prompts: true,
    });

    const replacement = defineTool(
      lookup.name,
      { ...lookup.config, description: "A new description" },
      lookup.handler,
    );
    const addition = tool("addition");
    const catalog = composeMcpCatalog(base, {
      add: [addition],
      override: [replacement],
      instructions: ["", "Project instructions.", " ", "More instructions."],
    });

    expect(catalog.definitions).toEqual([
      replacement,
      guide,
      task,
      retained,
      addition,
    ]);
    expect(catalog.instructions).toBe(
      "Base instructions.\nExisting line.\n\nProject instructions.\n\nMore instructions.",
    );
    expect(base.definitions).toEqual([lookup, guide, task, retained]);
  });

  it("replaces a fixed resource by its canonical URI and a template by name", () => {
    const previousTemplate = template("items", "mcp://items/{id}");
    const replacement = resource("lookup", "https://EXAMPLE.test:443/guide");
    const newTemplate = template("items", "mcp://entries/{id}");
    const catalog = composeMcpCatalog(
      {
        ...base,
        definitions: [...base.definitions, previousTemplate],
      },
      { override: [newTemplate, replacement] },
    );

    expect(catalog.definitions).toEqual([
      lookup,
      replacement,
      task,
      retained,
      newTemplate,
    ]);
    expect(replacement.uri).toBe(guide.uri);
  });

  const conflicts: {
    scenario: string;
    definitions?: readonly IMcpDefinition[];
    startup?: IMcpStartup;
    error: string;
  }[] = [
    {
      scenario: "a duplicate inherited key",
      definitions: [lookup, tool("lookup")],
      error: "Duplicate MCP registration tool:lookup",
    },
    {
      scenario: "an addition with an inherited key",
      startup: { add: [tool("lookup")] },
      error: "Duplicate MCP registration tool:lookup",
    },
    {
      scenario: "duplicate project additions",
      startup: { add: [tool("new"), tool("new")] },
      error: "Duplicate MCP registration tool:new",
    },
    {
      scenario: "an unknown override",
      startup: { override: [tool("unknown")] },
      error: "Unknown MCP override tool:unknown",
    },
    {
      scenario: "a repeated override",
      startup: { override: [tool("lookup"), tool("lookup")] },
      error: "Repeated MCP override tool:lookup",
    },
    {
      scenario: "an override of a Startup addition",
      startup: { add: [tool("new")], override: [tool("new")] },
      error: "Unknown MCP override tool:new",
    },
    {
      scenario: "a duplicate canonical resource URI",
      startup: {
        add: [resource("new-guide", "https://EXAMPLE.test:443/guide")],
      },
      error: "Duplicate MCP registration resource:https://example.test/guide",
    },
    {
      scenario: "a duplicate resource name at another URI",
      startup: { add: [resource("lookup", "mcp://other-guide")] },
      error: "Duplicate MCP resource name lookup",
    },
    {
      scenario: "a fixed resource renamed through an override",
      startup: { override: [resource("renamed", guide.uri)] },
      error: "name must remain lookup",
    },
    {
      scenario: "a duplicate template name",
      startup: {
        add: [
          template("items", "mcp://items/{id}"),
          template("items", "mcp://more/{id}"),
        ],
      },
      error: "Duplicate MCP registration resourceTemplate:items",
    },
    {
      scenario: "identical URI templates under different names",
      startup: {
        add: [
          template("items", "mcp://items/{id}"),
          template("other", "mcp://items/{id}"),
        ],
      },
      error: "Duplicate MCP resourceTemplate URI mcp://items/{id}",
    },
    {
      scenario: "a template name shared with a fixed resource",
      startup: { add: [template("lookup", "mcp://items/{id}")] },
      error: "Duplicate MCP resource name lookup",
    },
  ];

  it.each(conflicts)("rejects $scenario before registration", (scenario) => {
    const createHandler = jest.fn(() => () => ({ content: [] }));
    const unrelated = defineTool("unrelated", {}, { createHandler });
    expect(() =>
      composeMcpCatalog(
        {
          ...base,
          definitions: [
            ...(scenario.definitions ?? base.definitions),
            unrelated,
          ],
        },
        scenario.startup,
      ),
    ).toThrow(scenario.error);
    expect(createHandler).not.toHaveBeenCalled();
  });

  it("advertises only the capabilities supported by the effective definitions", () => {
    const completedPrompt = definePrompt(
      "task",
      {
        argsSchema: {
          subject: completable(z.string(), () => ["subject"]).optional(),
        },
      },
      () => ({ messages: [] }),
    );
    const completedTemplate = defineResourceTemplate(
      "items",
      new ResourceTemplate("mcp://items/{id}", {
        list: undefined,
        complete: { id: () => ["item"] },
      }),
      {},
      (uri) => ({ contents: [{ uri: uri.href, text: "item" }] }),
    );

    expect(
      composeMcpCatalog({ definitions: [], instructions: "" }).capabilities,
    ).toEqual({});
    expect(
      composeMcpCatalog(base, { add: [completedPrompt] }).capabilities,
    ).toEqual({
      resources: true,
      tools: true,
      prompts: true,
      completions: true,
    });
    expect(
      composeMcpCatalog(base, { add: [completedTemplate] }).capabilities,
    ).toEqual({
      resources: true,
      tools: true,
      prompts: true,
      completions: true,
    });

    expect(
      composeMcpCatalog(
        { definitions: [completedPrompt, completedTemplate], instructions: "" },
        {
          override: [prompt("task"), template("items", "mcp://items/{id}")],
        },
      ).capabilities,
    ).toEqual({ prompts: true, resources: true });
  });
});
