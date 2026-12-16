import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/** Browser SDKs must not detect Node's experimental localStorage during SSR. */
export function hostEnvironment(environment = process.env, mode = "dev") {
  const nodeOptions = [
    environment.NODE_OPTIONS,
    "--no-experimental-webstorage",
  ];
  const hasHeapLimit = /--max[-_]old[-_]space[-_]size(?:=|\s)/.test(
    environment.NODE_OPTIONS ?? "",
  );
  if (mode === "build" && !hasHeapLimit) {
    nodeOptions.push("--max-old-space-size=8192");
  }
  return {
    ...environment,
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_OPTIONS: nodeOptions.filter(Boolean).join(" "),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const mode = process.argv[2];
  if (mode !== "dev" && mode !== "start" && mode !== "build") {
    console.error(
      "Usage: node tools/runtime/host.mjs dev|start|build [Nx options]",
    );
    process.exitCode = 1;
  } else {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const require = createRequire(import.meta.url);
    const nxManifestPath = require.resolve("nx/package.json");
    const nxManifest = require(nxManifestPath);
    const child = spawn(
      process.execPath,
      [
        resolve(dirname(nxManifestPath), nxManifest.bin.nx),
        "run",
        `host:next:${mode}`,
        ...process.argv.slice(3),
      ],
      { cwd: root, env: hostEnvironment(process.env, mode), stdio: "inherit" },
    );
    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.once(signal, () => child.kill(signal));
    }
    child.once("error", (error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
    child.once("exit", (code, signal) => {
      process.exitCode = code ?? (signal === "SIGINT" ? 130 : 143);
    });
  }
}
