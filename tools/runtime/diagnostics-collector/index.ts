import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";
import { validDiagnosticsSource } from "@sps/backend-utils/diagnostics";
import { captureFile, FileReader } from "./file";
import { JournalReader } from "./journal";
import { collectBatch, type IReader } from "./reader";

async function start() {
  const source = process.env.DIAGNOSTICS_SOURCE;
  if (!validDiagnosticsSource(source)) {
    throw new Error("Missing diagnostics source");
  }
  const [mode, input, stream] = process.argv.slice(2);
  if (mode === "capture" && input) {
    await captureFile(input, source, process.stdin);
    return;
  }
  let reader: IReader;
  if (mode === "file" && input && stream && validDiagnosticsSource(stream)) {
    reader = new FileReader(input, source, stream);
  } else if (mode === "journal") {
    const service = process.env.DIAGNOSTICS_SERVICE;
    const machine = (await readFile("/run/sps/host-machine-id", "utf8")).trim();
    if (
      !service ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(service) ||
      !/^[a-f0-9]{32}$/.test(machine)
    ) {
      throw new Error("Invalid journal configuration");
    }
    reader = new JournalReader({
      source,
      service,
      machine,
      directory: "/var/log/journal/" + machine,
    });
  } else {
    throw new Error("Invalid collector input");
  }
  const host = process.env.DIAGNOSTICS_DATABASE_HOST;
  const database = process.env.DIAGNOSTICS_DATABASE_NAME;
  const username = process.env.DIAGNOSTICS_DATABASE_USERNAME;
  const passwordFile = process.env.DIAGNOSTICS_DATABASE_PASSWORD_FILE;
  const port = Number(process.env.DIAGNOSTICS_DATABASE_PORT ?? 5432);
  if (
    !host ||
    !database ||
    !username ||
    !passwordFile ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("Incomplete collector database connection");
  }
  const password = (await readFile(passwordFile, "utf8")).trim();
  if (!password) {
    throw new Error("Empty collector database credential");
  }
  const sql = postgres({
    host,
    port,
    database,
    username,
    password,
    max: 1,
    connect_timeout: 5,
    idle_timeout: 30,
    ssl:
      process.env.DIAGNOSTICS_DATABASE_TLS === "true" ? "verify-full" : false,
    connection: {
      statement_timeout: 10_000,
      lock_timeout: 5_000,
      application_name: "sps_diagnostics_collector",
    },
    onnotice: () => undefined,
  });
  // The provider root initializes the API database client. This process only
  // has the restricted collector connection, so use its isolated entry point.
  const { DiagnosticsStore } = await import("@sps/providers-db/diagnostics");
  const store = new DiagnosticsStore(source, sql);
  const controller = new AbortController();
  process.once("SIGTERM", () => controller.abort());
  process.once("SIGINT", () => controller.abort());
  let failures = 0;
  try {
    while (!controller.signal.aborted) {
      let wait = 5_000;
      try {
        const batch = await collectBatch(reader, store);
        if (batch.coverageGap) {
          console.warn("Diagnostics input coverage gap");
        }
        if (failures) {
          console.info("Diagnostics delivery recovered");
        }
        failures = 0;
        if (batch.more) {
          wait = 0;
        }
      } catch {
        if (!failures) {
          console.error("Diagnostics delivery unavailable");
        }
        failures = Math.min(failures + 1, 6);
        wait = Math.min(60_000, 1_000 * 2 ** failures);
      }
      if (wait && !controller.signal.aborted) {
        await delay(wait, undefined, { signal: controller.signal }).catch(
          () => undefined,
        );
      }
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (import.meta.main) {
  start().catch(() => {
    // Connection errors can contain credentials and transport errors can contain journal entries.
    // The collector's own log uses fixed messages only.
    console.error("Diagnostics collector could not start");
    process.exitCode = 1;
  });
}
