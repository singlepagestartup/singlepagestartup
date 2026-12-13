import { isHostDocumentPath, isSeoIndexablePage } from "@sps/shared-utils";
import type { IRouteRecord, Service as RoutingService } from "../routing";

interface IBinding {
  name: string;
  column: "id" | "slug";
}

interface IPathStep {
  bindings: string[];
  segments?: string[];
}

interface IPathStepsProps {
  mask: string;
  after: string[];
  routing: Pick<RoutingService, "searchRecords" | "searchRecord">;
  signal: AbortSignal;
}

function bindingValue(
  record: IRouteRecord | undefined,
  column: IBinding["column"],
) {
  if (
    !record ||
    !isSeoIndexablePage({
      variant: typeof record.variant === "string" ? record.variant : undefined,
    })
  ) {
    return undefined;
  }
  const value = record[column];
  if (
    (typeof value === "string" && value.length) ||
    typeof value === "number"
  ) {
    return encodeURIComponent(String(value));
  }
  return undefined;
}

/** Walk ID-ordered bindings lexicographically so a scan can resume mid-mask. */
export async function* pathSteps({
  mask,
  after,
  routing,
  signal,
}: IPathStepsProps): AsyncGenerator<IPathStep> {
  const parts: (string | IBinding)[] = [];
  for (const part of mask.split("/").filter(Boolean)) {
    if (!part.includes("[")) {
      parts.push(part);
      continue;
    }
    const binding = /^\[([a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)\.(id|slug)\]$/.exec(
      part,
    );
    if (!binding) {
      // Pagination and other mask tokens do not resolve a public content binding.
      return;
    }
    parts.push({ name: binding[1], column: binding[2] as IBinding["column"] });
  }
  if (
    !isHostDocumentPath(
      parts.map((part) => (typeof part === "string" ? part : "record")),
    )
  ) {
    return;
  }

  const exactIds = new Map<string, Promise<string[]>>();
  async function* walk(
    index: number,
    segments: string[],
    bound: string[],
    resuming: boolean,
  ): AsyncGenerator<IPathStep> {
    signal.throwIfAborted();
    const part = parts[index];
    if (part === undefined) {
      yield { segments, bindings: bound };
      return;
    }
    if (typeof part === "string") {
      yield* walk(index + 1, [...segments, part], bound, resuming);
      return;
    }

    const resumeId = resuming ? after[bound.length] : undefined;
    if (resumeId && after.length > bound.length + 1) {
      const record = await routing.searchRecord(part.name, resumeId, signal);
      const value = bindingValue(record, part.column);
      if (value) {
        yield* walk(
          index + 1,
          [...segments, value],
          [...bound, resumeId],
          true,
        );
      }
    }

    const records = routing.searchRecords({
      name: part.name,
      after: resumeId,
      signal,
      exactIds,
    });
    for await (const { id, record } of records) {
      const keys = [...bound, id];
      const value = bindingValue(record, part.column);
      if (value) {
        yield* walk(index + 1, [...segments, value], keys, false);
      }
      if (
        !value ||
        parts.slice(index + 1).some((entry) => typeof entry !== "string")
      ) {
        // Checkpoint skipped rows and completed prefixes even when no path was emitted.
        yield { bindings: keys };
      }
    }
  }

  yield* walk(0, [], [], after.length > 0);
}
