import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "dotenv";

function directory(path) {
  // Do not follow a linked namespace or issue into a different project.
  if (!existsSync(path) || !lstatSync(path).isDirectory()) {
    throw new Error("Missing or invalid scenario directory: " + path);
  }
  return path;
}

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path);
    if (entry.isFile() && /\.scenario\.spec\.tsx?$/.test(entry.name))
      return [path];
    return [];
  });
}

function requiredEnv(dir) {
  const path = join(dir, "scenario.json");
  if (!lstatSync(path, { throwIfNoEntry: false })) return [];
  try {
    if (lstatSync(path).isFile()) {
      const config = JSON.parse(readFileSync(path, "utf8"));
      if (
        Object.keys(config).length === 1 &&
        Array.isArray(config.requiredEnv) &&
        config.requiredEnv.every(
          (name) => typeof name === "string" && /^[A-Z_][A-Z_0-9]*$/.test(name),
        )
      )
        return config.requiredEnv;
    }
  } catch {
    // Malformed JSON may contain secrets. Report the path and shape only.
  }
  throw new Error(
    path +
      " must contain only requiredEnv, an array of environment variable names",
  );
}

export function scenarios(root, project, issue) {
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(project) ||
    (issue !== undefined && !/^\d+$/.test(issue))
  ) {
    throw new Error("Expected a project namespace and numeric issue number");
  }
  const base = directory(join(root, "apps/api/specs/scenario", project));
  const names =
    issue !== undefined
      ? ["issue-" + issue]
      : readdirSync(base)
          .filter((name) => /^issue-\d+$/.test(name))
          .sort();
  if (!names.length) throw new Error("No issue scenarios in " + base);
  return names.map((name) => {
    const dir = directory(join(base, name));
    const files = filesUnder(dir).sort();
    if (!files.length) throw new Error("No scenario spec files in " + dir);
    return { name: project + "/" + name, files, required: requiredEnv(dir) };
  });
}

export function scenarioEnvironment(root) {
  const load = (name) => {
    const path = join(root, name);
    return existsSync(path) ? parse(readFileSync(path)) : {};
  };
  return {
    ...load("apps/host/.env.local"),
    ...load("apps/api/.env"),
    ...process.env,
  };
}

export function validateEnvironment(env, selection) {
  const required = new Set([
    "RBAC_SECRET_KEY",
    ...selection.flatMap((suite) => suite.required),
  ]);
  if (env.SCENARIO_ENSURE_SUBJECT === "1") {
    required.add("RBAC_SUBJECT_IDENTITY_EMAIL");
    required.add("RBAC_SUBJECT_IDENTITY_PASSWORD");
  }
  const missing = [...required].filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(
      "Set non-empty " +
        missing.join(", ") +
        " in the process environment, apps/api/.env or apps/host/.env.local before running scenarios",
    );
  }
}

function positiveInteger(value, name, maximum) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > maximum)
    throw new Error(name + " must be a positive integer up to " + maximum);
  return number;
}

export function scenarioOptions(env) {
  const configuredHost = env.SCENARIO_API_HOST ?? "127.0.0.1";
  const reuse = env.SCENARIO_REUSE_API === "1";
  // A private server must use one address family for the probe, bind and
  // credentialed requests, even when localhost resolves to two addresses.
  const host =
    !reuse && configuredHost === "localhost" ? "127.0.0.1" : configuredHost;
  if (
    !["127.0.0.1", "localhost", "::1", "[::1]"].includes(host) &&
    !(reuse && /^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(host))
  ) {
    throw new Error(
      "Use a loopback SCENARIO_API_HOST for a private API or set SCENARIO_REUSE_API=1 for an existing API",
    );
  }
  for (const key of [
    "SCENARIO_REUSE_API",
    "SCENARIO_BOOTSTRAP_INFRA",
    "SCENARIO_ENSURE_SUBJECT",
  ]) {
    if (env[key] !== undefined && !["0", "1"].includes(env[key]))
      throw new Error(key + " must be 0 or 1");
  }
  return {
    host: host === "::1" ? "[::1]" : host,
    port: positiveInteger(
      env.SCENARIO_API_PORT ?? "4000",
      "SCENARIO_API_PORT",
      65535,
    ),
    reuse,
    timeout:
      1000 *
      positiveInteger(
        env.SCENARIO_TIMEOUT_SECONDS ?? "1800",
        "SCENARIO_TIMEOUT_SECONDS",
        2147483,
      ),
  };
}
