import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const emailKey = "RBAC_SUBJECT_IDENTITY_EMAIL";
const passwordKey = "RBAC_SUBJECT_IDENTITY_PASSWORD";
const environmentLabel = "sps.first-admin.environment";
const serviceLabel = "sps.first-admin.service";
const runLabel = "sps.first-admin.run";
const terminal = new Set([
  "complete",
  "failed",
  "shutdown",
  "rejected",
  "remove",
  "orphaned",
]);

export function validateInput({ environment, run, email, password }) {
  if (
    !["production", "preview"].includes(environment) ||
    !/^\d+-\d+$/.test(run)
  ) {
    throw new Error(
      "First administrator requires a deployment environment and run ID.",
    );
  }
  if (typeof email !== "string" || typeof password !== "string") {
    throw new Error("First administrator credentials must be strings.");
  }
  if (!email && !password) {
    return false;
  }
  if (/[\r\n]/.test(email) || /[\r\n]/.test(password)) {
    throw new Error(
      "First administrator credentials must be single-line values.",
    );
  }
  const address = email.trim().toLowerCase();
  // Match Zod's standard email format used by password registration. The
  // deployment controller does not install application dependencies.
  const validEmail =
    /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
  if (
    !validEmail.test(address) ||
    address.length > 254 ||
    address === "admin@example.com"
  ) {
    throw new Error(`Set ${emailKey} to a valid administrator address.`);
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      `Set ${passwordKey} to a password of 8 characters and at most 72 UTF-8 bytes.`,
    );
  }
  return true;
}

function docker(args, input) {
  const result = spawnSync("docker", args, {
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 8 * 1024 * 1024,
    timeout: 120000,
  });
  if (result.status !== 0 || result.error) {
    // Docker output can contain container environment values. Report only the operation.
    throw new Error(`Docker ${args[0]} ${args[1]} failed.`);
  }
  return result.stdout.trim();
}

function lines(output) {
  return output ? output.split(/\r?\n/) : [];
}

function resources(dockerCommand, kind, labels) {
  return lines(
    dockerCommand([
      kind,
      "ls",
      "--quiet",
      ...labels.flatMap((label) => ["--filter", `label=${label}`]),
    ]),
  );
}

function serviceTasks(dockerCommand, service) {
  const ids = lines(
    dockerCommand(["service", "ps", "--quiet", "--no-trunc", service]),
  );
  if (!ids.length) {
    return [];
  }
  return JSON.parse(dockerCommand(["inspect", "--type", "task", ...ids]));
}

async function waitFor(callback, timeout, interval) {
  const deadline = Date.now() + timeout;
  do {
    if (callback()) {
      return;
    }
    await delay(interval);
  } while (Date.now() < deadline);
  throw new Error("First administrator deployment step timed out.");
}

async function removeResources(dockerCommand, labels, timeout, interval) {
  await waitFor(
    () => {
      const services = resources(dockerCommand, "service", labels);
      for (const service of services) {
        try {
          dockerCommand(["service", "rm", service]);
        } catch {
          // A transient removal error must not leave the secrets in use unnoticed.
        }
      }
      return !resources(dockerCommand, "service", labels).length;
    },
    timeout,
    interval,
  );

  // Service removal is asynchronous. Retry secret removal until Swarm has released it.
  await waitFor(
    () => {
      const secrets = resources(dockerCommand, "secret", labels);
      for (const secret of secrets) {
        try {
          dockerCommand(["secret", "rm", secret]);
        } catch {
          // A remaining reference or a transient error is retried and checked below.
        }
      }
      return !resources(dockerCommand, "secret", labels).length;
    },
    timeout,
    interval,
  );
}

export async function provisionFirstAdministrator({
  environment,
  run,
  service,
  image,
  email,
  password,
  snapshotRelease = "",
  dockerCommand = docker,
  waitTimeout = 30 * 60 * 1000,
  cleanupTimeout = 60 * 1000,
  interval = 2000,
}) {
  const enabled = validateInput({ environment, run, email, password });
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(service)) {
    throw new Error("Invalid API service name.");
  }
  if (
    snapshotRelease &&
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(snapshotRelease)
  ) {
    throw new Error("Invalid seed snapshot release.");
  }

  const scope = [
    `${environmentLabel}=${environment}`,
    `${serviceLabel}=${service}`,
  ];
  const labels = [...scope, `${runLabel}=${run}`];
  const labelArgs = labels.flatMap((label) => ["--label", label]);
  const name = `sps-first-admin-${environment}-${run}`;

  // The host lock serializes invocations. After a lost connection, leave any
  // still-running task alone, then remove its resources on the next attempt.
  for (const previous of resources(dockerCommand, "service", scope)) {
    const tasks = serviceTasks(dockerCommand, previous);
    if (
      !tasks.length ||
      tasks.some((task) => !terminal.has(task.Status.State))
    ) {
      throw new Error("An earlier first administrator task has not finished.");
    }
  }
  await removeResources(dockerCommand, scope, cleanupTimeout, interval);
  if (!enabled) {
    return { status: "skipped", image };
  }

  // Resolve only after recovering abandoned resources, and return this exact
  // image to the deployment playbook for the normal API service.
  let pinnedImage = image;
  if (!image.includes("@")) {
    const digest = dockerCommand([
      "buildx",
      "imagetools",
      "inspect",
      "--format",
      "{{.Manifest.Digest}}",
      image,
    ]);
    pinnedImage = `${image}@${digest}`;
  }
  if (!/@sha256:[a-f0-9]{64}$/.test(pinnedImage)) {
    throw new Error("First administrator requires a pinned API image digest.");
  }

  try {
    dockerCommand(
      ["secret", "create", ...labelArgs, `${name}-email`, "-"],
      email,
    );
    dockerCommand(
      ["secret", "create", ...labelArgs, `${name}-password`, "-"],
      password,
    );
    const secret = (source, target) =>
      `source=${source},target=${target},uid=1000,gid=1000,mode=0400`;
    dockerCommand([
      "service",
      "create",
      "--detach",
      "--name",
      name,
      ...labelArgs,
      "--label",
      "traefik.enable=false",
      "--mode",
      "replicated-job",
      "--replicas",
      "1",
      "--restart-condition",
      "none",
      "--no-healthcheck",
      "--constraint",
      "node.role==manager",
      "--network",
      "traefik_overlay",
      "--env-file",
      "/home/code/api.env",
      "--with-registry-auth",
      "--no-resolve-image",
      "--log-driver",
      "none",
      "--mount",
      "type=bind,source=/home/code/api_data,target=/usr/src/app/apps/api/public/file-storage/dynamic",
      "--mount",
      "type=bind,source=/home/code/api_private,target=/var/lib/sps/private-files",
      ...(snapshotRelease
        ? [
            "--mount",
            `type=bind,source=/var/lib/sps/snapshots/${service}/${snapshotRelease},target=/run/sps/seed-snapshot,readonly`,
          ]
        : []),
      "--secret",
      secret(`${name}-email`, emailKey),
      "--secret",
      secret(`${name}-password`, passwordKey),
      pinnedImage,
      "./start.sh",
      "first-admin",
    ]);
    await waitFor(
      () => {
        const tasks = serviceTasks(dockerCommand, name);
        if (tasks.length !== 1) {
          if (tasks.length > 1) {
            throw new Error(
              "First administrator task was started more than once.",
            );
          }
          return false;
        }
        const { Status: status } = tasks[0];
        if (
          status.State === "complete" &&
          status.ContainerStatus?.ExitCode === 0
        ) {
          return true;
        }
        if (terminal.has(status.State)) {
          throw new Error(
            "First administrator task failed. The API deployment stopped.",
          );
        }
        return false;
      },
      waitTimeout,
      interval,
    );
    return { status: "complete", image: pinnedImage };
  } finally {
    await removeResources(dockerCommand, labels, cleanupTimeout, interval);
  }
}

export async function waitForApi({
  service,
  image,
  dockerCommand = docker,
  timeout = 35 * 60 * 1000,
  interval = 2000,
}) {
  if (!/@sha256:[a-f0-9]{64}$/.test(image)) {
    throw new Error("API readiness requires a pinned image digest.");
  }
  const digest = image.split("@")[1];
  await waitFor(
    () => {
      const [target] = JSON.parse(
        dockerCommand(["service", "inspect", service]),
      );
      const update = target.UpdateStatus?.State;
      if (update === "paused" || update?.startsWith("rollback")) {
        throw new Error("API rollout stopped before readiness.");
      }
      if (update && update !== "completed") {
        return false;
      }
      if (
        target.Spec.TaskTemplate.ContainerSpec.Image.split("@")[1] !== digest
      ) {
        return false;
      }
      const tasks = serviceTasks(dockerCommand, service).filter(
        (task) => task.DesiredState === "running",
      );
      if (
        !tasks.length ||
        tasks.length !== target.Spec.Mode.Replicated?.Replicas
      ) {
        return false;
      }
      return tasks.every((task) => {
        if (
          task.Status.State !== "running" ||
          task.Spec.ContainerSpec.Image.split("@")[1] !== digest
        ) {
          return false;
        }
        const containerId = task.Status.ContainerStatus?.ContainerID;
        if (!containerId) {
          return false;
        }
        const [container] = JSON.parse(
          dockerCommand(["inspect", "--type", "container", containerId]),
        );
        return container.State.Health?.Status === "healthy";
      });
    },
    timeout,
    interval,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [command, environment, run, service, image] = process.argv.slice(2);
  try {
    if (command === "validate") {
      const enabled = validateInput({
        environment: process.env.SPS_FIRST_ADMIN_ENVIRONMENT,
        run: process.env.SPS_FIRST_ADMIN_RUN,
        email: process.env[emailKey],
        password: process.env[passwordKey],
      });
      if (!enabled) {
        console.log(
          "First administrator skipped: neither credential was provided.",
        );
      }
    } else if (command === "provision") {
      let pair;
      try {
        pair = JSON.parse(readFileSync(0, "utf8"));
      } catch {
        throw new Error("Invalid first administrator credential input.");
      }
      const result = await provisionFirstAdministrator({
        environment,
        run,
        service,
        image,
        email: pair?.email,
        password: pair?.password,
        snapshotRelease: pair?.snapshotRelease,
      });
      console.log(JSON.stringify(result));
    } else if (command === "ready") {
      await waitForApi({ service: environment, image: run });
    } else {
      throw new Error("Unknown first administrator deployment command.");
    }
  } catch (error) {
    // The provision invocation is additionally hidden by Ansible no_log.
    if (command === "validate") {
      console.error(error.message);
    } else if (command === "ready") {
      console.error("The new API replica did not pass its readiness check.");
    } else {
      console.error("First administrator deployment failed.");
    }
    process.exitCode = 1;
  }
}
