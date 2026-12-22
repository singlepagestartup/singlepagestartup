import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

export type WorkspaceLayer = "singlepage" | "startup";
export type WorkspaceLayerSelection = WorkspaceLayer | "auto";

export interface IWorkspaceConfig {
  active_layer?: WorkspaceLayerSelection;
  default_layer?: WorkspaceLayer;
  repository_layers?: Record<string, WorkspaceLayer>;
}

export interface IResolvedWorkspaceLayer {
  layer: WorkspaceLayer;
  repositoryIdentity?: string;
  source: "active-layer" | "repository-map" | "default";
}

export class RepositoryLayerConfigError extends Error {
  readonly failures: string[];

  constructor(failures: string[]) {
    super(
      `Workspace repository-layer configuration failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`,
    );
    this.name = "RepositoryLayerConfigError";
    this.failures = failures;
  }
}

export function isRepositoryIdentity(
  value: string | undefined,
): value is string {
  return (
    value !== undefined && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)
  );
}

export function parseRepositoryIdentity(remote: string): string | undefined {
  const address = remote.trim();
  let repository: string | undefined;
  if (/^(?:https?|ssh):\/\//i.test(address)) {
    try {
      const url = new URL(address);
      if (url.hostname.toLowerCase() !== "github.com") return undefined;
      repository = url.pathname.slice(1);
    } catch {
      return undefined;
    }
  } else {
    repository = address.match(/^(?:[^@/:]+@)?github\.com[/:](.+)$/i)?.[1];
  }
  const normalized = repository?.replace(/\/$/, "").replace(/\.git$/, "");
  return isRepositoryIdentity(normalized) ? normalized : undefined;
}

export function resolveOriginRepositoryIdentity(
  repositoryRoot: string,
): string | undefined {
  const result = spawnSync("git", ["config", "--get", "remote.origin.url"], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });
  return result.status === 0
    ? parseRepositoryIdentity(result.stdout)
    : undefined;
}

export function resolveRepositoryIdentity(
  repositoryRoot: string,
): string | undefined {
  const fromOrigin = resolveOriginRepositoryIdentity(repositoryRoot);
  if (fromOrigin) return fromOrigin;

  return [process.env.TARGET_REPO, process.env.GITHUB_REPOSITORY].find(
    isRepositoryIdentity,
  );
}

export function readWorkspaceConfig(repositoryRoot: string): IWorkspaceConfig {
  const workspaceRoot = path.join(repositoryRoot, "apps/studio/workspace");
  const failures: string[] = [];
  const configPath = path.join(workspaceRoot, "utils/config.yaml");
  const localPath = path.join(workspaceRoot, "utils/config.local.yaml");
  const parseConfig = (sourcePath: string) => {
    if (!existsSync(sourcePath)) return {} as Record<string, unknown>;
    let parsed: unknown;
    try {
      parsed = parse(readFileSync(sourcePath, "utf8"));
    } catch (error) {
      failures.push(`${sourcePath}: ${String(error)}`);
      return {} as Record<string, unknown>;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      failures.push(`${sourcePath} must contain a YAML object`);
      return {} as Record<string, unknown>;
    }
    return parsed as Record<string, unknown>;
  };
  const committed = parseConfig(configPath) as IWorkspaceConfig;
  const local = parseConfig(localPath);
  const unexpectedLocalKeys = Object.keys(local).filter(
    (key) => key !== "active_layer",
  );
  if (unexpectedLocalKeys.length > 0) {
    failures.push(
      `${localPath} may define only active_layer; found ${unexpectedLocalKeys.join(", ")}`,
    );
  }
  const merged: IWorkspaceConfig = {
    ...committed,
    ...(local.active_layer == null
      ? {}
      : { active_layer: local.active_layer as WorkspaceLayerSelection }),
  };

  if (
    merged.active_layer != null &&
    !["auto", "singlepage", "startup"].includes(merged.active_layer)
  ) {
    failures.push(
      `${local.active_layer == null ? configPath : localPath} active_layer must be auto, singlepage, or startup`,
    );
  }
  if (
    merged.default_layer != null &&
    !["singlepage", "startup"].includes(merged.default_layer)
  ) {
    failures.push(`${configPath} default_layer must be singlepage or startup`);
  }
  if (
    merged.repository_layers != null &&
    (typeof merged.repository_layers !== "object" ||
      Array.isArray(merged.repository_layers))
  ) {
    failures.push(`${configPath} repository_layers must contain a YAML object`);
  }
  const normalizedMappings = new Map<string, WorkspaceLayer>();
  for (const [repository, layer] of Object.entries(
    merged.repository_layers ?? {},
  )) {
    if (
      !isRepositoryIdentity(repository) ||
      !["singlepage", "startup"].includes(layer)
    ) {
      failures.push(
        `${configPath} repository_layers has invalid mapping ${repository}: ${layer}`,
      );
    }
    const identity = repository.toLowerCase();
    const previousLayer = normalizedMappings.get(identity);
    if (previousLayer && previousLayer !== layer) {
      failures.push(
        `${configPath} repository_layers has conflicting mappings for ${repository}`,
      );
    }
    normalizedMappings.set(identity, layer);
  }
  if (failures.length) throw new RepositoryLayerConfigError(failures);
  return merged;
}

/** Only explicit mappings establish a trusted framework source. */
export function mappedRepositoryLayer(
  config: IWorkspaceConfig,
  repositoryIdentity?: string,
): WorkspaceLayer | undefined {
  if (!repositoryIdentity) return undefined;
  const key = repositoryIdentity.toLowerCase();
  return Object.entries(config.repository_layers ?? {}).find(
    ([identity]) => identity.toLowerCase() === key,
  )?.[1];
}

export function resolveWorkspaceLayer(options: {
  repositoryRoot: string;
  requestedLayer?: WorkspaceLayerSelection;
  repositoryIdentity?: string;
}): IResolvedWorkspaceLayer {
  const config = readWorkspaceConfig(options.repositoryRoot);
  const repositoryIdentity =
    options.repositoryIdentity ??
    resolveRepositoryIdentity(options.repositoryRoot);

  if (
    options.requestedLayer === "singlepage" ||
    options.requestedLayer === "startup"
  ) {
    return {
      layer: options.requestedLayer,
      repositoryIdentity,
      source: "active-layer",
    };
  }

  const configuredRepositoryLayer = mappedRepositoryLayer(
    config,
    repositoryIdentity,
  );
  const repositoryLayer = repositoryIdentity
    ? (configuredRepositoryLayer ?? config.default_layer ?? "startup")
    : undefined;
  const localLayer =
    config.active_layer === "singlepage" || config.active_layer === "startup"
      ? config.active_layer
      : undefined;

  if (repositoryLayer) {
    if (localLayer && localLayer !== repositoryLayer) {
      throw new RepositoryLayerConfigError([
        `config.local.yaml active_layer ${localLayer} conflicts with repository ${repositoryIdentity} resolved as ${repositoryLayer}`,
      ]);
    }
    return {
      layer: repositoryLayer,
      repositoryIdentity,
      source: configuredRepositoryLayer ? "repository-map" : "default",
    };
  }

  if (localLayer) {
    return {
      layer: localLayer,
      repositoryIdentity,
      source: "active-layer",
    };
  }

  return {
    layer: config.default_layer ?? "startup",
    repositoryIdentity,
    source: "default",
  };
}
