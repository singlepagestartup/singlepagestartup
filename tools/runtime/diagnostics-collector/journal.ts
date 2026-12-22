import { spawn } from "node:child_process";
import type { IDiagnosticEvent } from "@sps/shared-utils";
import {
  batchSize,
  boundedLines,
  parseDiagnostic,
  parseJson,
  retentionMs,
  type IBatch,
  type IReader,
} from "./reader";

export interface IJournalSource {
  source: string;
  service: string;
  machine: string;
  directory: string;
}

interface IJournalEntry {
  __CURSOR?: unknown;
  _MACHINE_ID?: unknown;
  CONTAINER_TAG?: unknown;
  CONTAINER_NAME?: unknown;
  COM_DOCKER_SWARM_SERVICE_NAME?: unknown;
  SPS_DIAGNOSTICS_SOURCE?: unknown;
  MESSAGE?: unknown;
}

// Docker can split large lines into 16 KiB messages. journalctl encodes
// binary messages as octet arrays, which can occupy several times that space.
const maximumJournalLineBytes = 256 * 1024;

/** Docker adds these fields to the journal entry outside the application's message. */
export function journalRecord(value: unknown, config: IJournalSource) {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const entry = value as IJournalEntry;
  if (
    entry._MACHINE_ID !== config.machine ||
    entry.CONTAINER_TAG !== "sps-api-" + config.service ||
    entry.COM_DOCKER_SWARM_SERVICE_NAME !== "api_" + config.service ||
    entry.SPS_DIAGNOSTICS_SOURCE !== config.source ||
    typeof entry.CONTAINER_NAME !== "string" ||
    !entry.CONTAINER_NAME.replace(/^\//, "").startsWith(
      "api_" + config.service + ".",
    ) ||
    typeof entry.MESSAGE !== "string"
  ) {
    return undefined;
  }
  return parseDiagnostic(entry.MESSAGE, config.source);
}

function startCursor(now: number) {
  return "since:" + new Date(now).toISOString();
}

function validJournalCursor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 2048 &&
    /^s=[a-zA-Z0-9;=_-]+$/.test(value)
  );
}

export class JournalReader implements IReader {
  readonly stream: string;

  constructor(private config: IJournalSource) {
    this.stream = "journal:" + config.machine;
  }

  private async scan(cursor: string) {
    const since = cursor.startsWith("since:");
    if (!since && !validJournalCursor(cursor)) {
      throw new Error("Invalid journal checkpoint");
    }
    const args = [
      "--no-pager",
      "--quiet",
      "--output=json",
      "--all",
      "--output-fields=MESSAGE,CONTAINER_TAG,CONTAINER_NAME,COM_DOCKER_SWARM_SERVICE_NAME,SPS_DIAGNOSTICS_SOURCE,_MACHINE_ID",
      "--directory=" + this.config.directory,
      since
        ? "--since=" + cursor.slice(6).replace("T", " ").replace("Z", " UTC")
        : "--cursor=" + cursor,
      "CONTAINER_TAG=sps-api-" + this.config.service,
      "COM_DOCKER_SWARM_SERVICE_NAME=api_" + this.config.service,
      "SPS_DIAGNOSTICS_SOURCE=" + this.config.source,
    ];
    const child = spawn("journalctl", args, {
      stdio: ["ignore", "pipe", "ignore"],
      env: {
        PATH: process.env.PATH ?? "/usr/bin:/bin",
        LC_ALL: "C",
        TZ: "UTC",
      },
    });
    const completed = new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    let count = 0;
    let first = true;
    let gap = false;
    let last = cursor;
    const records: IDiagnosticEvent[] = [];
    let stopped = false;
    const timeout = setTimeout(() => child.kill("SIGKILL"), 15_000);
    try {
      for await (const line of boundedLines(
        child.stdout,
        maximumJournalLineBytes,
      )) {
        const value = line
          ? parseJson(line, maximumJournalLineBytes)
          : undefined;
        const entry = value as IJournalEntry | undefined;
        if (!validJournalCursor(entry?.__CURSOR)) {
          // A cursor is required even for non-events. Do not silently skip an unreadable journal row.
          throw new Error("Invalid journal row");
        }
        if (first) {
          first = false;
          if (!since && entry.__CURSOR === cursor) {
            continue;
          }
          gap = !since;
        }
        last = entry.__CURSOR;
        const record = journalRecord(value, this.config);
        if (record) {
          records.push(record);
        }
        count += 1;
        if (count === batchSize) {
          stopped = true;
          child.kill();
          break;
        }
      }
      const code = await completed;
      if (code !== 0 && !stopped) {
        throw new Error("Journal reader failed");
      }
    } finally {
      clearTimeout(timeout);
      child.kill();
      await completed.catch(() => undefined);
    }
    return {
      cursor: last,
      records,
      coverageGap: gap,
      more: stopped,
      empty: first,
    };
  }

  async read(cursor?: string): Promise<IBatch> {
    const initial = cursor ?? startCursor(Date.now() - retentionMs);
    try {
      const result = await this.scan(initial);
      if (initial.startsWith("since:") || !result.empty) {
        return result;
      }
    } catch (error) {
      if (initial.startsWith("since:")) {
        throw error;
      }
      // A rotated checkpoint may be unseekable. Confirm the journal remains readable.
    }
    const recovered = await this.scan(startCursor(Date.now() - retentionMs));
    return {
      ...recovered,
      cursor: recovered.empty ? startCursor(Date.now()) : recovered.cursor,
      coverageGap: true,
    };
  }
}
