import { z } from "zod";
import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { completable } from "@modelcontextprotocol/sdk/server/completable.js";
import {
  definePrompt,
  defineResource,
  defineResourceTemplate,
  defineTool,
} from "../registrations";
import type { IMcpStartup } from "../types";
import { okResponse } from "../../lib/content-management/response";

export const lookup = defineTool(
  "fixture-lookup",
  {
    description: "Look up a fixture by ID",
    inputSchema: { id: z.string().min(1) },
  },
  ({ id }) => okResponse("lookup", { id, source: "singlepage" }),
);

export const neighbor = defineTool(
  "fixture-neighbor",
  {
    description: "Read a neighboring fixture",
    inputSchema: { value: z.string() },
  },
  ({ value }) => okResponse("neighbor", value),
);

const readResource = defineResource(
  "fixture-lookup",
  "fixture://project/lookup",
  { description: "Base resource" },
  (uri) => ({ contents: [{ uri: uri.href, text: "singlepage resource" }] }),
);

const taskPrompt = definePrompt(
  "fixture-lookup",
  { description: "Base prompt", argsSchema: { task: z.string() } },
  ({ task }) => ({
    messages: [{ role: "user", content: { type: "text", text: task } }],
  }),
);

const laterTool = defineTool(
  "fixture-later",
  { inputSchema: { name: z.string() } },
  ({ name }) => okResponse("later", name),
);

export const baseCatalogV1 = {
  definitions: [lookup, neighbor, readResource, taskPrompt],
  instructions: "Singlepage fixture instructions",
};

export const baseCatalogV2 = {
  ...baseCatalogV1,
  definitions: [...baseCatalogV1.definitions, laterTool],
};

export const echo = defineTool(
  "fixture-echo",
  { description: "Echo a fixture value", inputSchema: { value: z.string() } },
  ({ value }) => okResponse("echo", value),
);

export const counter = defineTool(
  "fixture-counter",
  { description: "Count calls on this server", inputSchema: {} },
  {
    createHandler() {
      let count = 0;
      return () => okResponse("counter", ++count);
    },
  },
);

const addedResource = defineResource(
  "fixture-added",
  "fixture://project/added",
  { description: "Added resource" },
  (uri) => ({ contents: [{ uri: uri.href, text: "added resource" }] }),
);

const completeNames = (value: string) =>
  ["alpha", "alpine", "beta"].filter((name) => name.startsWith(value));

const addedPrompt = definePrompt(
  "fixture-added",
  {
    description: "Added prompt with completions",
    argsSchema: { name: completable(z.string(), completeNames) },
  },
  ({ name }) => ({
    messages: [
      { role: "user", content: { type: "text", text: `Added ${name}` } },
    ],
  }),
);

const resourceTemplate = defineResourceTemplate(
  "fixture-template",
  new ResourceTemplate("fixture://entries/{name}", {
    list: undefined,
    complete: { name: completeNames },
  }),
  { description: "Fixture entry by name" },
  (uri, variables) => ({
    contents: [{ uri: uri.href, text: `Entry ${variables.name}` }],
  }),
);

export const fixtureStartup = {
  add: [echo, counter, addedResource, addedPrompt, resourceTemplate],
  override: [
    defineTool(
      lookup.name,
      {
        ...lookup.config,
        description: "Look up a fixture by slug",
        inputSchema: { slug: z.string().min(1) },
      },
      ({ slug }, extra) => lookup.handler({ id: slug }, extra),
    ),
    defineResource(
      readResource.name,
      readResource.uri,
      { ...readResource.config, description: "Startup resource" },
      (uri) => ({ contents: [{ uri: uri.href, text: "startup resource" }] }),
    ),
    definePrompt(
      taskPrompt.name,
      { ...taskPrompt.config, description: "Startup prompt" },
      ({ task }) => ({
        messages: [
          { role: "user", content: { type: "text", text: `Startup ${task}` } },
        ],
      }),
    ),
  ],
  instructions: ["Startup fixture instructions"],
} satisfies IMcpStartup;
