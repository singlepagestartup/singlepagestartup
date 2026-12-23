/**
 * BDD Suite: #385 indexed error delivery.
 * Given an installation with its own API logger and journal reader,
 * When Console or Pino emits a diagnostic and delivery is interrupted,
 * Then the same safe record reaches the installation's store, a different
 * source is ignored, and the checkpoint advances only with the accepted batch.
 * The store boundary is controlled; PostgreSQL grants and the Linux journal are
 * covered by deployment verification.
 */
import { expect, test } from "bun:test";
import {
  mkdtemp,
  rm,
  appendFile,
  rename,
  writeFile,
  readFile,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import { join } from "node:path";
import type { IDiagnosticEvent } from "@sps/shared-utils";
import { captureFile, FileReader } from "./file";
import { journalRecord } from "./journal";
import { collectBatch, parseDiagnostic, type ICheckpointStore } from "./reader";

const source = "synthetic-project-a";
const otherSource = "synthetic-project-b";
const eventId = "6816554b-d636-4009-88bf-74930610acda";
const requestId = "d1aa0727-53d6-4d3e-bfe0-50279159d308";
const subjectId = "bb3bd074-f841-4259-8e15-03e20855e692";
const occurredAt = "2026-03-10T12:00:00.000Z";
const marker = "synthetic-private-value";

function wire(event: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    event,
    eventId,
    occurredAt,
    diagnosticsVersion: 1,
    diagnosticsSource: source,
    ...extra,
  });
}

async function runSynthetic(script: string, env: Record<string, string>) {
  const directory = await mkdtemp(
    join(os.tmpdir(), "sps-diagnostic-providers-"),
  );
  const stdoutPath = join(directory, "stdout");
  const stderrPath = join(directory, "stderr");
  try {
    // Older Bun releases can lose a child's piped output in a subdirectory test.
    const child = spawnSync(
      "bash",
      [
        "-c",
        'umask 077; "$1" --no-env-file -e "$2" > "$3" 2> "$4"',
        "diagnostics-test",
        process.execPath,
        script,
        stdoutPath,
        stderrPath,
      ],
      {
        cwd: process.cwd(),
        env: { PATH: process.env.PATH ?? "", ...env },
        stdio: "ignore",
      },
    );
    expect(child.status).toBe(0);
    const [stdout, stderr] = await Promise.all([
      readFile(stdoutPath, "utf8"),
      readFile(stderrPath, "utf8"),
    ]);
    return (stdout + stderr).trim().split("\n");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function emit(provider: "console" | "pino") {
  const specification =
    provider === "console"
      ? 'import { ConsoleLogger as Logger } from "./libs/shared/backend/utils/src/lib/logger/providers/console"; const logger = new Logger();'
      : 'import { PinoLogger as Logger } from "./libs/shared/backend/utils/src/lib/logger/providers/pino"; const logger = new Logger({level:"silent"});';
  const record = {
    event: "api.error",
    requestId,
    subjectId,
    actor: "subject",
    occurredAt,
    eventId,
    route: "/api/rbac/subjects/:id",
    method: "GET",
    status: 500,
    category: "Internal error",
    message: marker,
    body: marker,
    ids: { id: subjectId, password: marker },
    operation: {
      stage: "attachment.validate",
      attachmentTypes: ["image", marker],
    },
    locations: [
      {
        frames: ["libs/example/index.ts:10:2", marker + ".ts:1:1"],
        code: "23503",
        message: marker,
      },
    ],
    diagnosticsVersion: 99,
    diagnosticsSource: otherSource,
  };
  const script = [
    specification,
    "logger.errorEvent(" + JSON.stringify(record) + ")",
    "logger.errorEvent({event:'api.telegram.unavailable', requestId:" +
      JSON.stringify(requestId) +
      "})",
    "logger.errorEvent({event:'consistency.renew.exhausted', attempts:3, code:'40P01'})",
    "logger.errorEvent({event:'downstream.failure', status:503})",
    "logger.error('private message', {headers:{Authorization:'synthetic-secret'}})",
  ].join("\n");
  return runSynthetic(script, { SPS_DIAGNOSTICS_SOURCE: source });
}

for (const provider of ["console", "pino"] as const) {
  test(
    provider +
      " preserves separate errors and rejects arbitrary fields at delivery",
    async () => {
      const lines = await emit(provider);
      expect(lines).toHaveLength(5);
      expect(lines.join(" ")).not.toContain(marker);
      expect(lines.join(" ")).not.toContain("synthetic-secret");
      const records = lines.map((line) => parseDiagnostic(line, source));
      expect(new Set(records.map((record) => record?.eventId)).size).toBe(5);
      expect(records[0]).toMatchObject({
        eventId,
        occurredAt,
        requestId,
        subjectId,
        actor: "subject",
        route: "/api/rbac/subjects/:id",
        method: "GET",
        status: 500,
        ids: { id: subjectId },
        operation: { stage: "attachment.validate", attachmentTypes: ["image"] },
        locations: [{ code: "23503", frames: ["libs/example/index.ts:10:2"] }],
      });
      expect(records[1]).toMatchObject({
        event: "api.telegram.unavailable",
        requestId,
      });
      expect(records[1]?.subjectId).toBeUndefined();
      expect(records[2]).toMatchObject({
        event: "consistency.renew.exhausted",
        attempts: 3,
        code: "40P01",
      });
      expect(records[3]).toMatchObject({
        event: "downstream.failure",
        status: 503,
      });
      expect(records[4]).toMatchObject({ event: "runtime.error" });
      expect(records[4]?.requestId).toBeUndefined();
      for (const line of lines) {
        expect(parseDiagnostic(line, otherSource)).toBeUndefined();
      }
    },
  );
}

test("journal metadata isolates sources using the same service tag", () => {
  const machine = "a".repeat(32);
  const config = { source, service: "api", machine, directory: "/dev/null" };
  const entry = {
    _MACHINE_ID: machine,
    CONTAINER_TAG: "sps-api-api",
    COM_DOCKER_SWARM_SERVICE_NAME: "api_api",
    SPS_DIAGNOSTICS_SOURCE: source,
    CONTAINER_NAME: "api_api.1.synthetic-task",
    MESSAGE: wire("api.error", {
      requestId,
      actor: "anonymous",
      subjectId,
      cookie: marker,
    }),
  };
  expect(journalRecord(entry, config)).toMatchObject({
    eventId,
    requestId,
    actor: "anonymous",
  });
  expect(journalRecord(entry, config)?.subjectId).toBeUndefined();
  expect(
    journalRecord({ ...entry, SPS_DIAGNOSTICS_SOURCE: otherSource }, config),
  ).toBeUndefined();
  expect(
    journalRecord(
      { ...entry, COM_DOCKER_SWARM_SERVICE_NAME: "other_api" },
      config,
    ),
  ).toBeUndefined();
  expect(
    journalRecord(
      { ...entry, MESSAGE: JSON.stringify({ event: "api.error", eventId }) },
      config,
    ),
  ).toBeUndefined();
  expect(
    journalRecord(
      { ...entry, MESSAGE: wire("api.error", { diagnosticsVersion: 99 }) },
      config,
    ),
  ).toBeUndefined();
});

test("journal resume detects a rotated cursor and accepts the next available event", async () => {
  const directory = await mkdtemp(join(os.tmpdir(), "sps-journal-fixture-"));
  const machine = "b".repeat(32);
  const row = {
    __CURSOR: "s=synthetic;i=3",
    _MACHINE_ID: machine,
    CONTAINER_TAG: "sps-api-api",
    COM_DOCKER_SWARM_SERVICE_NAME: "api_api",
    SPS_DIAGNOSTICS_SOURCE: source,
    CONTAINER_NAME: "api_api.1.synthetic-task",
    MESSAGE: wire("api.error", { requestId }),
  };
  try {
    const fixture = join(directory, "fixture.json");
    await writeFile(fixture, JSON.stringify(row) + "\n");
    await writeFile(
      join(directory, "journalctl"),
      '#!/bin/sh\ncat "$(dirname "$0")/fixture.json"\n',
      { mode: 0o700 },
    );
    const configuration = JSON.stringify({
      source,
      service: "api",
      machine,
      directory,
    });
    const output = await runSynthetic(
      'import { JournalReader } from "./tools/runtime/diagnostics-collector/journal";' +
        "const reader = new JournalReader(" +
        configuration +
        ");" +
        'const recovered = await reader.read("s=synthetic;i=2");' +
        "const idle = await reader.read(recovered.cursor);" +
        "console.log(JSON.stringify({recovered,idle}));",
      {
        PATH: directory + ":" + (process.env.PATH ?? ""),
      },
    );
    const { recovered, idle } = JSON.parse(output[0]);
    expect(recovered.coverageGap).toBe(true);
    expect(recovered.cursor).toBe(row.__CURSOR);
    expect(
      recovered.records.map((record: IDiagnosticEvent) => record.eventId),
    ).toEqual([eventId]);
    expect(idle.records).toEqual([]);
    expect(idle.coverageGap).toBe(false);
    expect(idle.cursor).toBe(recovered.cursor);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("local capture keeps only bounded records for the configured source", async () => {
  const directory = await mkdtemp(join(os.tmpdir(), "sps-capture-"));
  const file = join(directory, "capture.ndjson");
  async function* input() {
    yield Buffer.from("ordinary console output\n");
    yield Buffer.from(marker.repeat(6500) + "\n");
    yield Buffer.from(wire("api.error", { body: marker, requestId }) + "\n");
    yield Buffer.from(
      wire("api.error", { diagnosticsSource: otherSource }) + "\n",
    );
  }
  try {
    await captureFile(file, source, input());
    const records = (await new FileReader(file, source, "capture").read())
      .records;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ eventId, requestId });
    expect(await readFile(file, "utf8")).not.toContain(marker);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("restarts and rotation replay only the missing synthetic records", async () => {
  const directory = await mkdtemp(join(os.tmpdir(), "sps-diagnostics-"));
  const file = join(directory, "input.ndjson");
  const first =
    wire("api.error", { requestId, actor: "subject", subjectId }) + "\n";
  const secondId = "aa2c3fd4-9c46-4c64-a84e-990e6f82523c";
  const second = wire("runtime.error", { eventId: secondId, requestId }) + "\n";
  let persisted: string | undefined;
  let unavailable = false;
  let interrupted = false;
  const received = new Map<string, IDiagnosticEvent>();
  const store: ICheckpointStore = {
    async checkpoint() {
      return persisted;
    },
    async deliver(batch) {
      if (unavailable) {
        throw new Error("Synthetic outage");
      }
      if (interrupted) {
        interrupted = false;
        // A write committed and the caller lost the response.
        for (const event of batch.records) {
          received.set(event.eventId, event);
        }
        persisted = batch.cursor;
        throw new Error("Synthetic response loss");
      }
      for (const event of batch.records) {
        received.set(event.eventId, event);
      }
      persisted = batch.cursor;
      return {
        applied: true,
        cursor: persisted,
        inserted: batch.records.length,
      };
    },
  };
  const reader = () => new FileReader(file, source, "synthetic-stream");
  try {
    await writeFile(file, first, { mode: 0o600 });
    await collectBatch(reader(), store);
    const checkpoint = persisted;
    expect([...received.keys()]).toEqual([eventId]);

    await appendFile(file, second);
    unavailable = true;
    await expect(collectBatch(reader(), store)).rejects.toThrow(
      "Synthetic outage",
    );
    expect(persisted).toBe(checkpoint);
    await rename(file, file + ".1");
    await writeFile(file, first);
    unavailable = false;
    interrupted = true;
    await expect(collectBatch(reader(), store)).rejects.toThrow(
      "Synthetic response loss",
    );
    await collectBatch(reader(), store);
    expect([...received.keys()]).toEqual([eventId, secondId]);
    expect(received.get(secondId)?.occurredAt).toBe(occurredAt);

    // Remove both old inodes without allowing the reader to catch up.
    await rename(file, file + ".1");
    await writeFile(file, "");
    await rename(file, file + ".1");
    await writeFile(file, second);
    const result = await collectBatch(reader(), store);
    expect(result.coverageGap).toBe(true);
    expect([...received.keys()]).toEqual([eventId, secondId]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
