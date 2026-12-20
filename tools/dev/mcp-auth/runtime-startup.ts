import { mock } from "bun:test";
import { runtimeStartup } from "../../../apps/mcp/content-management/fixtures/runtime-definitions";

mock.module("../../../apps/mcp/env.ts", () => ({}));
mock.module("../../../apps/mcp/content-management/startup/index.ts", () => ({
  startup: runtimeStartup,
}));
