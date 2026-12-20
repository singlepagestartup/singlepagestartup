import { mock } from "bun:test";
import type { IMcpStartup } from "../../../apps/mcp/content-management/types";

mock.module("../../../apps/mcp/env.ts", () => ({}));
mock.module("../../../apps/mcp/content-management/startup/index.ts", () => ({
  startup: {} satisfies IMcpStartup,
}));
