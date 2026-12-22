import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  scenarios,
  scenarioEnvironment,
  scenarioOptions,
  validateEnvironment,
} from "./scenario-config.mjs";
import { ScenarioProcesses } from "./scenario-processes.mjs";

const root = process.cwd();
const usage = "Usage: scenario-runner.mjs <project-namespace> [issue-number]";

function failure(message, code = 1) {
  return Object.assign(new Error(message), { exitCode: code });
}

async function freePort(host, preferred) {
  const probe = createServer();
  try {
    return await new Promise((resolve, reject) => {
      probe.once("error", reject);
      probe.listen(preferred, host === "[::1]" ? "::1" : host, () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
      });
    });
  } catch (error) {
    if (preferred && error.code === "EADDRINUSE") return freePort(host, 0);
    throw error;
  }
}

function startApi(processes, env, dir) {
  const log = openSync(join(dir, "api.log"), "wx", 0o600);
  try {
    return processes.start(
      "bun",
      [join(root, "tools/testing/scenario-api.ts"), join(dir, "ready")],
      { cwd: join(root, "apps/api"), env, stdio: ["ignore", log, log] },
    );
  } finally {
    closeSync(log);
  }
}

async function waitForApi(child, dir, signal) {
  const ready = join(dir, "ready");
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (existsSync(ready) && readFileSync(ready, "utf8") === String(child.pid))
      return;
    await delay(50, undefined, { signal });
  }
  throw failure("Bun did not confirm API startup within 60 seconds", 124);
}

async function prepareApi(env, signal) {
  const base = env.API_SERVICE_URL;
  const response = await fetch(base + "/api/http-cache/clear", {
    redirect: "manual",
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    headers: { "X-RBAC-SECRET-KEY": env.RBAC_SECRET_KEY },
  }).catch(() => {
    throw failure(
      "HTTP cache preflight failed. Check API availability, SCENARIO_API_HOST and SCENARIO_API_PORT (5 second timeout)",
    );
  });
  await response.body?.cancel();
  if (response.status !== 200) {
    const reason = [401, 403].includes(response.status)
      ? "Check that RBAC_SECRET_KEY matches the running API and MIDDLEWARE_HTTP_CACHE=true."
      : "Start the API with MIDDLEWARE_HTTP_CACHE=true.";
    throw failure(
      "Expected GET /api/http-cache/clear to return 200, got " +
        response.status +
        ". " +
        reason,
    );
  }

  if (env.SCENARIO_ENSURE_SUBJECT !== "1") return;
  // create_rbac_subject.sh installs the first administrator. Scenarios only
  // check access to an existing test identity on the selected server.
  const login = await fetch(
    base +
      "/api/rbac/subjects/authentication/email-and-password/authentication",
    {
      method: "POST",
      body: new URLSearchParams({
        data: JSON.stringify({
          login: env.RBAC_SUBJECT_IDENTITY_EMAIL,
          password: env.RBAC_SUBJECT_IDENTITY_PASSWORD,
        }),
      }),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    },
  );
  // A malformed response can echo credentials in a JSON syntax error.
  const body = await login.json().catch(() => undefined);
  if (!login.ok || !body?.data?.jwt)
    throw failure(
      "Scenario login failed. Use an existing dedicated test account",
    );
}

async function runJest(processes, env, files, dir) {
  const report = join(dir, "jest.json");
  const { done } = processes.start(
    process.execPath,
    [
      "--experimental-vm-modules",
      "node_modules/jest/bin/jest.js",
      "--config",
      "apps/api/jest.scenario.config.ts",
      "--runInBand",
      "--json",
      "--outputFile",
      report,
      "--runTestsByPath",
      ...files,
    ],
    {
      env: {
        ...env,
        TS_NODE_COMPILER_OPTIONS: JSON.stringify({
          moduleResolution: "node16",
          module: "Node16",
          customConditions: null,
        }),
      },
    },
  );
  function readReport() {
    try {
      const result = JSON.parse(readFileSync(report, "utf8"));
      if (Array.isArray(result.testResults)) return result;
    } catch {
      // A report may still be in progress until Jest exits.
    }
  }
  let timer;
  let size = 0;
  // An open handle can keep Jest alive after a successful or failed suite.
  const stuck = new Promise((_, reject) => {
    timer = setInterval(() => {
      const current = statSync(report, { throwIfNoEntry: false })?.size;
      if (!current || current === size) return;
      size = current;
      if (!readReport()) return;
      clearInterval(timer);
      timer = setTimeout(
        () =>
          reject(
            failure(
              "Jest did not exit within 10 seconds after its report",
              124,
            ),
          ),
        10000,
      );
    }, 100);
  });
  try {
    const code = await Promise.race([done, stuck]);
    if (code !== 0) return code;
    const result = readReport();
    if (
      !result?.success ||
      !result.testResults.length ||
      !(result.numPassedTests > 0)
    ) {
      throw failure(
        "Jest exited successfully without a report confirming any passed tests",
      );
    }
    const reported = result.testResults.map((suite) => suite?.name);
    const missing = files.filter((file) => !reported.includes(file));
    if (missing.length || reported.length !== files.length) {
      throw failure(
        "Jest report does not match the selected scenario files. " +
          (missing.length
            ? "Missing " + missing.join(", ")
            : "Expected " +
              files.length +
              " files, received " +
              reported.length),
      );
    }
    return 0;
  } finally {
    clearInterval(timer);
  }
}

async function withProcesses(timeout, operation) {
  const controller = new AbortController();
  const { signal } = controller;
  const interrupt = () => controller.abort(failure("Interrupted", 130));
  const terminate = () => controller.abort(failure("Terminated", 143));
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", terminate);
  const deadline = setTimeout(
    () =>
      controller.abort(
        failure(
          "Scenario timed out. Check test data for incomplete cleanup",
          124,
        ),
      ),
    timeout,
  );
  const processes = new ScenarioProcesses();
  const canceled = new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
  try {
    return await Promise.race([operation(processes, signal), canceled]);
  } finally {
    clearTimeout(deadline);
    controller.abort();
    try {
      await processes.stop();
    } finally {
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", terminate);
    }
  }
}

async function runSuite(suite, settings, options) {
  const dir = mkdtempSync(join(tmpdir(), "sps-scenario-"));
  try {
    return await withProcesses(options.timeout, async (processes, signal) => {
      const port = options.reuse
        ? options.port
        : await freePort(options.host, options.port);
      signal.throwIfAborted();
      const url = "http://" + options.host + ":" + port;
      const env = {
        ...settings,
        API_SERVICE_URL: url,
        NEXT_PUBLIC_API_SERVICE_URL: url,
        API_SERVICE_PORT: String(port),
        MIDDLEWARE_HTTP_CACHE: settings.MIDDLEWARE_HTTP_CACHE || "true",
      };
      console.info(
        "[scenario]",
        suite.name,
        options.reuse ? "External API on port" : "Private API on port",
        port,
      );
      const api = options.reuse
        ? null
        : startApi(
            processes,
            {
              ...env,
              API_SERVICE_BIND_HOST:
                options.host === "[::1]" ? "::1" : options.host,
            },
            dir,
          );
      const run = async () => {
        if (api) await waitForApi(api.child, dir, signal);
        await prepareApi(env, signal);
        signal.throwIfAborted();
        return runJest(processes, env, suite.files, dir);
      };
      if (!api) return run();
      const stopped = api.done.then((code) => {
        throw failure(
          "The private API stopped unexpectedly (exit " +
            code +
            "). Check apps/api/.env, Postgres and Redis",
        );
      });
      return Promise.race([run(), stopped]);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main([project, issue, ...extra]) {
  if (!project || extra.length) throw failure(usage);
  const suites = scenarios(root, project, issue);
  if (process.env.SCENARIO_BOOTSTRAP_INFRA === "1") {
    const { timeout } = scenarioOptions(process.env);
    const code = await withProcesses(
      timeout,
      (processes) => processes.start("./up.sh", []).done,
    );
    if (code !== 0) return code;
  }
  const env = scenarioEnvironment(root);
  const options = scenarioOptions(env);
  validateEnvironment(env, suites);
  for (const suite of suites) {
    const code = await runSuite(suite, env, options);
    if (code !== 0) return code;
  }
  return 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error("[scenario]", error.message);
  process.exitCode = error.exitCode ?? 1;
}
