import { spawnSync } from "node:child_process";
import {
  resolveThoughtsLayer,
  thoughtsPath,
  type ThoughtsCategory,
} from "./paths";

function main(args: string[]): void {
  const repoOption = args.indexOf("--repo");
  let targetRepo: string | undefined;
  if (repoOption !== -1) {
    if (repoOption !== args.length - 2)
      throw new Error("Expected --repo owner/name at the end of the command.");
    targetRepo = args[repoOption + 1];
    args = args.slice(0, repoOption);
  }

  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  });
  const repositoryRoot =
    result.status === 0 ? result.stdout.trim() : process.cwd();
  const [command, category, relative] = args;

  if (command === "layer" && args.length === 1) {
    console.log(resolveThoughtsLayer(repositoryRoot, targetRepo));
  } else if (command === "path" && (args.length === 2 || args.length === 3)) {
    console.log(
      thoughtsPath(
        repositoryRoot,
        category as ThoughtsCategory,
        relative,
        targetRepo,
      ),
    );
  } else {
    throw new Error(
      "Usage: thoughts/index.ts layer [--repo owner/name] | path <category> [relative] [--repo owner/name]",
    );
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
