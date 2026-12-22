import { existsSync, lstatSync } from "node:fs";
import path from "node:path";
import {
  isRepositoryIdentity,
  resolveOriginRepositoryIdentity,
  resolveWorkspaceLayer,
  type WorkspaceLayer,
} from "../../studio/workspace/repository-layer";

export const THOUGHTS_CATEGORIES = [
  "tickets",
  "research",
  "plans",
  "processes",
  "handoffs",
  "retrospectives",
  "prs",
] as const;

export type ThoughtsCategory = (typeof THOUGHTS_CATEGORIES)[number];

export function resolveThoughtsLayer(
  repositoryRoot: string,
  targetRepo?: string,
): WorkspaceLayer {
  const configPath = path.join(
    repositoryRoot,
    "apps/studio/workspace/utils/config.yaml",
  );
  if (!existsSync(configPath)) {
    throw new Error(`Missing workspace layer configuration: ${configPath}`);
  }

  const origin = resolveOriginRepositoryIdentity(repositoryRoot);
  if (targetRepo !== undefined) {
    if (!isRepositoryIdentity(targetRepo)) {
      throw new Error("Invalid target repository; expected owner/name.");
    }
    if (origin && origin.toLowerCase() !== targetRepo.toLowerCase()) {
      throw new Error(
        `Target repository '${targetRepo}' conflicts with local origin '${origin}'.`,
      );
    }
  }

  return resolveWorkspaceLayer({
    repositoryRoot,
    requestedLayer: "auto",
    repositoryIdentity: origin ?? targetRepo,
  }).layer;
}

export function thoughtsPath(
  repositoryRoot: string,
  category: ThoughtsCategory,
  relative = "",
  targetRepo?: string,
): string {
  if (!THOUGHTS_CATEGORIES.includes(category)) {
    throw new Error(`Unknown thoughts category '${category}'.`);
  }
  if (
    path.posix.isAbsolute(relative) ||
    path.win32.isAbsolute(relative) ||
    relative.includes("\\") ||
    relative.includes("\0") ||
    relative.split("/").includes("..")
  ) {
    throw new Error(
      `Thoughts path must stay inside its category and layer: ${relative}`,
    );
  }

  const layer = resolveThoughtsLayer(repositoryRoot, targetRepo);
  const result = path.posix.join("thoughts/shared", category, layer, relative);

  // Existing symbolic links could redirect a write outside the selected layer.
  let current = repositoryRoot;
  for (const segment of result.split("/")) {
    current = path.join(current, segment);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (!entry) break;
    if (entry.isSymbolicLink()) {
      throw new Error(`Thoughts path crosses a symbolic link: ${current}`);
    }
  }
  return result;
}
