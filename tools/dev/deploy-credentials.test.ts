/**
 * BDD Suite: Deployment credentials and first administrator provisioning.
 * Given separate preview and production deployments,
 * When the workflow invokes Ansible and a one-time Swarm task,
 * Then only the installation task receives the pair and cleanup precedes API rollout.
 */
import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse } from "yaml";
import {
  provisionFirstAdministrator,
  validateInput,
  waitForApi,
} from "../deployer/api/first-admin.mjs";

const deployer = path.resolve(import.meta.dir, "../deployer");
const scratch = mkdtempSync(path.join(os.tmpdir(), "sps-deploy-input-"));
const marker = "test 'quotes' = \`not a command\` $()";
const env = {
  PATH: process.env.PATH,
  NODE_ENV: "test" as const,
  HOME: scratch,
  GITHUB_TOKEN: marker,
  SECRET_CONTENT: marker,
  GITHUB_REPOSITORY: "test/fixture",
  SECRET_NAME: "PREVIEW_DATABASE_PASSWORD",
};

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

test("Ansible gets DB and RBAC values from its environment, never argv", () => {
  const result = spawnSync(
    "bash",
    [
      "-c",
      `source ./ansible_vars.sh
     ansible-playbook() {
       [[ "$*" != *"$SECRET_CONTENT"* && "$*" == *DATABASE_PASSWORD* && "$*" == *RBAC_SUBJECT_IDENTITY_PASSWORD* ]] || return 1
       bash -c '[[ "$DATABASE_PASSWORD" = "$SECRET_CONTENT" && "$RBAC_SECRET_KEY" = "$SECRET_CONTENT" && "$RBAC_SUBJECT_IDENTITY_PASSWORD" = "$SECRET_CONTENT" ]]'
     }
     DATABASE_PASSWORD="$SECRET_CONTENT"
     RBAC_SECRET_KEY="$SECRET_CONTENT"
     RBAC_SUBJECT_IDENTITY_PASSWORD="$SECRET_CONTENT"
     ansible_with_vars ./api/create_api.yaml DATABASE_PASSWORD RBAC_SECRET_KEY RBAC_SUBJECT_IDENTITY_PASSWORD`,
    ],
    { cwd: deployer, env },
  );
  expect(result.status).toBe(0);
});

test("the GitHub secret writer gets the original token and content on stdin", () => {
  const file = path.join(scratch, "input");
  const result = spawnSync(
    "bash",
    [
      "-c",
      `source ./github/input.sh
     node() { [[ "$#" = 1 && "$*" != *"$SECRET_CONTENT"* ]] && cat > "$INPUT_FILE"; }
     github_command create_secret SECRET_NAME SECRET_CONTENT`,
    ],
    { cwd: deployer, env: { ...env, INPUT_FILE: file } },
  );
  expect(result.status).toBe(0);
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
    GITHUB_REPOSITORY: "test/fixture",
    GITHUB_TOKEN: marker,
    SECRET_NAME: "PREVIEW_DATABASE_PASSWORD",
    SECRET_CONTENT: marker,
  });
});

interface IWorkflowStep {
  name: string;
  env?: Record<string, string>;
  run?: string;
}

const workflow = parse(
  readFileSync(
    path.resolve(deployer, "../../.github/workflows/ansible.yml"),
    "utf8",
  ),
);
const steps: IWorkflowStep[] = workflow.jobs.ansible.steps;

const firstAdminEmail = "first-admin@example.test";
const firstAdminPassword = "Test! 'quoted' $`\\= test";
const firstAdminImage = `registry.example.test/api@sha256:${"a".repeat(64)}`;

test("the first administrator pair is scoped to the protected installation job", () => {
  const install = workflow.jobs.install;
  expect(workflow.jobs.ansible.environment).toBeUndefined();
  expect(install.environment).toBeDefined();
  const recipients = (install.steps as IWorkflowStep[]).filter((step) =>
    Object.keys(step.env ?? {}).some((key) =>
      key.startsWith("RBAC_SUBJECT_IDENTITY_"),
    ),
  );
  expect(recipients).toHaveLength(1);
  expect(recipients[0]).toMatchObject({
    if: "${{ github.job == 'install' }}",
    env: {
      RBAC_SUBJECT_IDENTITY_EMAIL:
        "${{ github.ref_protected && secrets.RBAC_SUBJECT_IDENTITY_EMAIL || '' }}",
      RBAC_SUBJECT_IDENTITY_PASSWORD:
        "${{ github.ref_protected && secrets.RBAC_SUBJECT_IDENTITY_PASSWORD || '' }}",
    },
  });
});

test("the protected installation steps reject mismatched refs and select the intended environment", () => {
  const directory = mkdtempSync(path.join(scratch, "first-admin-ref-"));
  const step = steps.find(
    ({ name }) =>
      name === "Install services and optionally create the first administrator",
  )!;
  writeFileSync(path.join(directory, "install.sh"), step.run!);
  writeFileSync(
    path.join(directory, "up.sh"),
    '#!/bin/bash\nprintf "%s" "${1:-PRODUCTION}"\n',
    { mode: 0o700 },
  );
  const run = (
    ref: string,
    branch: string,
    environment: string,
    requested = false,
    protectedBranch = false,
  ) =>
    spawnSync("bash", ["install.sh"], {
      cwd: directory,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test" as const,
        GITHUB_REF: ref,
        BRANCH_NAME: branch,
        SPS_FIRST_ADMIN_ENVIRONMENT: environment,
        SPS_FIRST_ADMIN_REQUESTED: String(requested),
        SPS_FIRST_ADMIN_REF_PROTECTED: String(protectedBranch),
      },
    });
  expect(run("refs/heads/ansible-up", "ansible-up", "production").stdout).toBe(
    "PRODUCTION",
  );
  expect(
    run("refs/heads/ansible-up", "ansible-up", "production", true, false)
      .status,
  ).not.toBe(0);
  expect(
    run("refs/heads/ansible-up", "ansible-up", "production", true, true).stdout,
  ).toBe("PRODUCTION");
  expect(
    run("refs/heads/ansible-up-preview", "ansible-up-preview", "preview")
      .stdout,
  ).toBe("PREVIEW");
  expect(
    run("refs/tags/ansible-up", "ansible-up", "production").status,
  ).not.toBe(0);
  expect(
    run("refs/heads/ansible-up-preview", "ansible-up-preview", "production")
      .status,
  ).not.toBe(0);
  expect(
    run("refs/heads/Ansible-Up", "Ansible-Up", "production").status,
  ).not.toBe(0);
});

test("the first administrator rejects invalid or incomplete credentials before provisioning", () => {
  const input = {
    environment: "production",
    run: "100-1",
    email: firstAdminEmail,
    password: firstAdminPassword,
  };
  expect(validateInput(input)).toBe(true);
  expect(validateInput({ ...input, email: "", password: "" })).toBe(false);
  for (const invalid of [
    { email: "" },
    { email: "admin@example.com" },
    { email: "invalid" },
    { password: "" },
    { password: "short" },
    { password: "Б".repeat(37) },
    { email: firstAdminEmail + "\n" },
    { password: firstAdminPassword + "\r" },
  ]) {
    expect(() => validateInput({ ...input, ...invalid })).toThrow();
  }
});

test("the deployment wrapper gives credentials exclusively to API setup and keeps them out of output", () => {
  const directory = mkdtempSync(path.join(scratch, "first-admin-up-"));
  mkdirSync(path.join(directory, "api"));
  for (const file of [
    "up.sh",
    "get_env.sh",
    "get_environment_type.sh",
    "first_admin_credentials.sh",
    "api/first-admin.mjs",
  ]) {
    copyFileSync(path.join(deployer, file), path.join(directory, file));
  }
  writeFileSync(
    path.join(directory, ".env"),
    "INDEXNOW_KEY=\nPREVIEW_INDEXNOW_KEY=\n",
  );
  const stages = [
    "create_inventory",
    "server",
    "aws",
    "certbot",
    "traefik",
    "portainer",
    "postgres",
    "redis",
    "llm",
    "api",
    "mcp",
    "telegram",
    "host",
  ];
  const resultFile = path.join(directory, "stages");
  writeFileSync(path.join(directory, "expected-email"), firstAdminEmail, {
    mode: 0o600,
  });
  writeFileSync(path.join(directory, "expected-password"), firstAdminPassword, {
    mode: 0o600,
  });
  for (const stage of stages) {
    const guard =
      stage === "api"
        ? '[[ "$RBAC_SUBJECT_IDENTITY_EMAIL" == "$(cat expected-email)" && "$RBAC_SUBJECT_IDENTITY_PASSWORD" == "$(cat expected-password)" && "$SPS_FIRST_ADMIN_ENVIRONMENT" == "preview" && "$SPS_FIRST_ADMIN_RUN" == "100-1" ]] || exit 1'
        : '[[ -z "${RBAC_SUBJECT_IDENTITY_EMAIL+x}${RBAC_SUBJECT_IDENTITY_PASSWORD+x}${SPS_FIRST_ADMIN_ENVIRONMENT+x}${SPS_FIRST_ADMIN_RUN+x}" ]] || exit 1';
    writeFileSync(
      path.join(directory, `${stage}.sh`),
      `#!/bin/bash\n${guard}\nprintf '%s\\n' '${stage}' >> "$RESULT_FILE"\n`,
      { mode: 0o700 },
    );
  }
  const run = (password: string) =>
    spawnSync("bash", ["up.sh", "PREVIEW"], {
      cwd: directory,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test" as const,
        HOME: scratch,
        RESULT_FILE: resultFile,
        RBAC_SUBJECT_IDENTITY_EMAIL: firstAdminEmail,
        RBAC_SUBJECT_IDENTITY_PASSWORD: password,
        SPS_FIRST_ADMIN_ENVIRONMENT: "preview",
        SPS_FIRST_ADMIN_RUN: "100-1",
      },
    });
  const invalid = run("");
  expect(invalid.status).not.toBe(0);
  const missing = run(firstAdminPassword);
  expect(missing.status).not.toBe(0);
  expect(missing.stderr).toContain("HOST_SERVICE_REVALIDATION_SECRET");
  writeFileSync(
    path.join(directory, ".env"),
    "HOST_SERVICE_REVALIDATION_SECRET=deployment-fixture\n",
  );
  const successful = run(firstAdminPassword);
  expect(successful.status).toBe(0);
  expect(readFileSync(resultFile, "utf8").trim().split("\n")).toEqual(stages);
  expect(
    successful.stdout + successful.stderr + invalid.stdout + invalid.stderr,
  ).not.toContain(firstAdminPassword);
  expect(
    successful.stdout + successful.stderr + invalid.stdout + invalid.stderr,
  ).not.toContain(firstAdminEmail);
});

interface ITaskFixture {
  ID: string;
  DesiredState: string;
  Status: { State: string; ContainerStatus: { ExitCode: number } };
}

interface ISwarmFixtureResource {
  labels: string[];
}

class SwarmFixture {
  readonly commands: { args: string[]; input?: string }[] = [];
  readonly services = new Map<
    string,
    ISwarmFixtureResource & { task: ITaskFixture }
  >();
  readonly secrets = new Map<string, ISwarmFixtureResource>();
  taskState = "complete";
  secretRemovalFails = false;

  private labels(args: string[], flag: string) {
    return args.flatMap((arg, index) =>
      arg === flag ? [args[index + 1]] : [],
    );
  }

  readonly command = (args: string[], input?: string) => {
    this.commands.push({ args, input });
    const [kind, operation, ...rest] = args;
    if (kind === "buildx" && operation === "imagetools") {
      return firstAdminImage.split("@")[1];
    }
    if (operation === "ls" && (kind === "service" || kind === "secret")) {
      const required = this.labels(rest, "--filter").map((label) =>
        label.slice(6),
      );
      const collection = kind === "service" ? this.services : this.secrets;
      return [...collection]
        .filter(([, value]) =>
          required.every((label) => value.labels.includes(label)),
        )
        .map(([id]) => id)
        .join("\n");
    }
    if (kind === "secret" && operation === "create") {
      this.secrets.set(rest[rest.length - 2], {
        labels: this.labels(rest, "--label"),
      });
      return "secret-id";
    }
    if (kind === "service" && operation === "create") {
      const name = rest[rest.indexOf("--name") + 1];
      this.services.set(name, {
        labels: this.labels(rest, "--label"),
        task: {
          ID: `${name}-task`,
          DesiredState: this.taskState,
          Status: {
            State: this.taskState,
            ContainerStatus: {
              ExitCode: this.taskState === "complete" ? 0 : 1,
            },
          },
        },
      });
      return name;
    }
    if (kind === "service" && operation === "ps") {
      return this.services.get(rest[rest.length - 1])?.task.ID ?? "";
    }
    if (kind === "inspect" && rest[0] === "task") {
      return JSON.stringify(
        [...this.services.values()]
          .map(({ task }) => task)
          .filter(({ ID }) => rest.includes(ID)),
      );
    }
    if (kind === "service" && operation === "rm") {
      this.services.delete(rest[0]);
      return rest[0];
    }
    if (kind === "secret" && operation === "rm") {
      if (this.secretRemovalFails) {
        throw new Error("Secret is still in use");
      }
      this.secrets.delete(rest[0]);
      return rest[0];
    }
    throw new Error(
      "Unexpected Docker command in first administrator scenario",
    );
  };
}

function provision(fixture: SwarmFixture, changes = {}) {
  return provisionFirstAdministrator({
    environment: "production",
    run: "100-1",
    service: "api",
    image: firstAdminImage,
    email: firstAdminEmail,
    password: firstAdminPassword,
    dockerCommand: fixture.command,
    waitTimeout: 10,
    cleanupTimeout: 10,
    interval: 1,
    ...changes,
  });
}

test("first installation gives only the isolated Swarm job the secret files and removes them after completion", async () => {
  const fixture = new SwarmFixture();
  expect(
    await provision(fixture, { image: "registry.example.test/api" }),
  ).toEqual({ status: "complete", image: firstAdminImage });
  const inputs = fixture.commands.filter(({ input }) => input !== undefined);
  expect(inputs.map(({ input }) => input)).toEqual([
    firstAdminEmail,
    firstAdminPassword,
  ]);
  expect(
    inputs.every(
      ({ args }) =>
        args.slice(0, 2).join(" ") === "secret create" && args.at(-1) === "-",
    ),
  ).toBe(true);
  const created = fixture.commands.find(
    ({ args }) => args.slice(0, 2).join(" ") === "service create",
  )!;
  expect(created.args).toContain(firstAdminImage);
  expect(created.args.join(" ")).not.toContain("/run/sps/seed-snapshot");
  expect(created.args).toContain("replicated-job");
  expect(created.args).toContain("traefik.enable=false");
  expect(created.args).toContain(
    "source=sps-first-admin-production-100-1-email,target=RBAC_SUBJECT_IDENTITY_EMAIL,uid=1000,gid=1000,mode=0400",
  );
  expect(created.args).toContain(
    "source=sps-first-admin-production-100-1-password,target=RBAC_SUBJECT_IDENTITY_PASSWORD,uid=1000,gid=1000,mode=0400",
  );
  expect(created.args.slice(-2)).toEqual(["./start.sh", "first-admin"]);
  expect(
    JSON.stringify(fixture.commands.map(({ args }) => args)),
  ).not.toContain(firstAdminEmail);
  expect(
    JSON.stringify(fixture.commands.map(({ args }) => args)),
  ).not.toContain(firstAdminPassword);
  expect(fixture.services.size).toBe(0);
  expect(fixture.secrets.size).toBe(0);
});

test("the API deployment delivers the selected private release to the isolated first administrator job", async () => {
  const home = mkdtempSync(path.join(scratch, "snapshot-"));
  const directory = path.join(home, ".local/state/sps/fixture/snapshot");
  const script = path.join(deployer, "api/snapshot.mjs");
  const archive = path.join(home, "archive");
  const pack = (settings = {}) =>
    spawnSync("node", [script, "pack", archive], {
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        DATABASE_NAME: "fixture",
        HOME: home,
        ...settings,
      },
    });
  const empty = pack();
  expect(empty.status).toBe(0);
  expect(empty.stdout.trim()).toBe("");
  expect(pack({ DUMP_SNAPSHOT_DIR: directory }).status).not.toBe(0);

  const release = randomUUID();
  const resource = "website-builder.model.widget";
  const data = JSON.stringify([
    { id: randomUUID(), deletedAt: null, text: marker },
  ]);
  const digest = (content: string) =>
    createHash("sha256").update(content).digest("hex");
  mkdirSync(path.join(directory, "records"), { recursive: true });
  mkdirSync(path.join(directory, "objects"));
  const object = path.join(directory, "objects/private");
  writeFileSync(object, marker);
  writeFileSync(path.join(directory, `records/${resource}.json`), data);
  writeFileSync(
    path.join(directory, "manifest.json"),
    JSON.stringify({
      version: 1,
      source: "fixture",
      release,
      entities: { [resource]: 1 },
      files: {
        [`records/${resource}.json`]: digest(data),
        "objects/private": digest(marker),
      },
    }),
  );
  expect(pack({ SEED_SNAPSHOT_RELEASE: randomUUID() }).status).not.toBe(0);
  expect(pack({ SNAPSHOT_SOURCE: "other" }).status).not.toBe(0);
  const manifestPath = path.join(directory, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  writeFileSync(
    manifestPath,
    JSON.stringify({ ...manifest, entities: { [resource]: 2 } }),
  );
  expect(pack().status).not.toBe(0);
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const result = pack();
  expect(result.status).toBe(0);
  expect(result.stdout.trim()).toBe(release);
  expect(result.stderr).toBe("");
  const publish = () => {
    const stage = mkdtempSync(path.join(home, "stage-"));
    expect(spawnSync("tar", ["-xzf", archive, "-C", stage]).status).toBe(0);
    return spawnSync("node", [script, "publish", stage, release], {
      encoding: "utf8",
    });
  };
  expect(publish().status).toBe(0);
  expect(publish().status).toBe(0);
  const installed = path.join(home, release, "objects/private");
  expect(readFileSync(installed, "utf8")).toBe(marker);
  writeFileSync(installed, "unexpected");
  expect(publish().status).not.toBe(0);
  expect(readFileSync(installed, "utf8")).toBe("unexpected");

  const fixture = new SwarmFixture();
  await provision(fixture, { snapshotRelease: release });
  const created = fixture.commands.find(
    ({ args }) => args.slice(0, 2).join(" ") === "service create",
  )!;
  expect(created.args).toContain(
    `type=bind,source=/var/lib/sps/snapshots/api/${release},target=/run/sps/seed-snapshot,readonly`,
  );
  await expect(
    provision(fixture, { snapshotRelease: "../wrong" }),
  ).rejects.toThrow("Invalid seed snapshot");

  writeFileSync(object, "changed");
  expect(pack().status).not.toBe(0);
  rmSync(object);
  expect(pack().status).not.toBe(0);
  symlinkSync(installed, object);
  const invalid = pack();
  expect(invalid.status).not.toBe(0);
  expect(invalid.stdout + invalid.stderr).not.toContain(marker);
  expect(invalid.stdout + invalid.stderr).not.toContain(directory);
});

test("a failed first administrator task stops deployment and cleans up its own resources", async () => {
  const fixture = new SwarmFixture();
  fixture.taskState = "failed";
  await expect(provision(fixture)).rejects.toThrow(
    "First administrator task failed",
  );
  expect(fixture.services.size).toBe(0);
  expect(fixture.secrets.size).toBe(0);
});

test("a retry cleans up completed runs from its environment only, and can proceed without credentials", async () => {
  const fixture = new SwarmFixture();
  fixture.secretRemovalFails = true;
  await expect(provision(fixture)).rejects.toThrow("timed out");
  expect(fixture.services.size).toBe(0);
  expect(fixture.secrets.size).toBe(2);
  fixture.secretRemovalFails = false;
  expect(
    await provision(fixture, {
      environment: "preview",
      run: "101-1",
      email: "",
      password: "",
    }),
  ).toMatchObject({ status: "skipped" });
  expect(fixture.secrets.size).toBe(2);
  expect(
    await provision(fixture, { run: "100-2", email: "", password: "" }),
  ).toMatchObject({ status: "skipped" });
  expect(fixture.secrets.size).toBe(0);
});

test("an earlier active first administrator task prevents a competing installation", async () => {
  const fixture = new SwarmFixture();
  const labels = [
    "sps.first-admin.environment=production",
    "sps.first-admin.service=api",
    "sps.first-admin.run=99-1",
  ];
  fixture.services.set("previous", {
    labels,
    task: {
      ID: "previous-task",
      DesiredState: "running",
      Status: { State: "running", ContainerStatus: { ExitCode: 0 } },
    },
  });
  fixture.secrets.set("previous-password", { labels });
  await expect(provision(fixture)).rejects.toThrow(
    "earlier first administrator task",
  );
  expect(fixture.services.size).toBe(1);
  expect(fixture.secrets.size).toBe(1);
  expect(
    fixture.commands.some(
      ({ args }) => args[1] === "create" || args[1] === "rm",
    ),
  ).toBe(false);
});

test("a lost deployment response leaves a completed task that the next run removes before making a fresh attempt", async () => {
  const fixture = new SwarmFixture();
  const labels = [
    "sps.first-admin.environment=production",
    "sps.first-admin.service=api",
    "sps.first-admin.run=99-1",
  ];
  fixture.services.set("previous", {
    labels,
    task: {
      ID: "previous-task",
      DesiredState: "complete",
      Status: { State: "complete", ContainerStatus: { ExitCode: 0 } },
    },
  });
  fixture.secrets.set("previous-password", { labels });
  expect(await provision(fixture)).toEqual({
    status: "complete",
    image: firstAdminImage,
  });
  const removePrevious = fixture.commands.findIndex(
    ({ args }) => args.join(" ") === "service rm previous",
  );
  const createNext = fixture.commands.findIndex(
    ({ args }) => args[0] === "secret" && args[1] === "create",
  );
  expect(removePrevious).toBeGreaterThanOrEqual(0);
  expect(removePrevious).toBeLessThan(createNext);
  expect(fixture.services.size).toBe(0);
  expect(fixture.secrets.size).toBe(0);
});

test("API readiness waits for the pinned task and its actual container health", async () => {
  let healthChecks = 0;
  await waitForApi({
    service: "api_api",
    image: firstAdminImage,
    timeout: 100,
    interval: 1,
    dockerCommand: (args: string[]) => {
      if (args[0] === "service" && args[1] === "inspect") {
        return JSON.stringify([
          {
            UpdateStatus: { State: "completed" },
            Spec: {
              TaskTemplate: { ContainerSpec: { Image: firstAdminImage } },
              Mode: { Replicated: { Replicas: 1 } },
            },
          },
        ]);
      }
      if (args[0] === "service" && args[1] === "ps") {
        return "new-task";
      }
      if (args[0] === "inspect" && args[2] === "task") {
        return JSON.stringify([
          {
            DesiredState: "running",
            Status: {
              State: "running",
              ContainerStatus: { ContainerID: "new-container" },
            },
            Spec: { ContainerSpec: { Image: firstAdminImage } },
          },
        ]);
      }
      if (args[0] === "inspect" && args[2] === "container") {
        healthChecks++;
        return JSON.stringify([
          {
            State: {
              Health: { Status: healthChecks === 1 ? "starting" : "healthy" },
            },
          },
        ]);
      }
      throw new Error("Unexpected Docker command");
    },
  });
  expect(healthChecks).toBe(2);
});

test.each([
  ["Add deployer PREVIEW settings to env file", "PREVIEW_"],
  ["Add deployer production settings to env file", ""],
])("%s writes exactly its declared values", (name, prefix) => {
  const step = steps.find((candidate) => candidate.name === name);
  if (!step?.run || !step.env) {
    throw new Error(`Missing deployer workflow step: ${name}`);
  }
  const variables = Object.keys(step.env);
  expect(step.env.PROJECT_NAME).toBe(`\${{ vars.${prefix}PROJECT_NAME }}`);
  expect(step.env.DATABASE_BACKUP_RETENTION_DAYS).toBe(
    `\${{ vars.${prefix}DATABASE_BACKUP_RETENTION_DAYS }}`,
  );
  expect(step.env.DATABASE_PASSWORD).toBe(
    `\${{ secrets.${prefix}DATABASE_PASSWORD }}`,
  );
  const values = Object.fromEntries(variables.map((key) => [key, marker]));
  values.GITHUB_REPOSITORY = "test/fixture"; // Built in on the Actions runner.
  writeFileSync(path.join(scratch, "write-env-step.sh"), step.run);
  const run = (password: string) =>
    spawnSync("bash", ["write-env-step.sh"], {
      cwd: scratch,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test" as const,
        HOME: scratch,
        ...values,
        DATABASE_PASSWORD: password,
        RBAC_SUBJECT_IDENTITY_EMAIL: firstAdminEmail,
        RBAC_SUBJECT_IDENTITY_PASSWORD: firstAdminPassword,
      },
    });
  const file = path.join(scratch, ".env");
  writeFileSync(file, "old", { mode: 0o644 });
  expect(run(marker).status).toBe(0);
  expect(statSync(file).mode & 0o777).toBe(0o600);
  const lines = readFileSync(file, "utf8").trimEnd().split("\n").sort();
  expect(lines).toEqual(
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .sort(),
  );
  expect(run("first\nINJECTED=1").status).not.toBe(0);
  expect(readFileSync(file, "utf8").trimEnd().split("\n").sort()).toEqual(
    lines,
  );
});

test.each([
  ["defaults", "", "", "256mb", "volatile-lru"],
  ["overrides", "512mb", "noeviction", "512mb", "noeviction"],
])(
  "Redis deployer passes memory %s to Ansible",
  (_, memory, policy, expectedMemory, expectedPolicy) => {
    const directory = mkdtempSync(path.join(scratch, "redis-"));
    for (const file of [
      "redis.sh",
      "get_env.sh",
      "get_environment_type.sh",
      "ansible_vars.sh",
    ]) {
      copyFileSync(path.join(deployer, file), path.join(directory, file));
    }
    writeFileSync(
      path.join(directory, "create_inventory.sh"),
      "#!/bin/bash\nexit 0\n",
      { mode: 0o700 },
    );
    writeFileSync(
      path.join(directory, ".env"),
      [
        "REDIS_PASSWORD=synthetic-password",
        "GITHUB_TOKEN=synthetic-token",
        "GITHUB_REPOSITORY=test/fixture",
        `REDIS_MAXMEMORY=${memory}`,
        `REDIS_MAXMEMORY_POLICY=${policy}`,
      ].join("\n"),
    );
    writeFileSync(
      path.join(directory, "run-check.sh"),
      `
    ansible-playbook() {
      if [[ "$1" == "./redis/create_redis.yaml" ]]; then
        printf '%s\\n' "$REDIS_MAXMEMORY" "$REDIS_MAXMEMORY_POLICY" > "$REDIS_TEST_RESULT"
      fi
    }
    source ./redis.sh up
  `,
    );
    const resultFile = path.join(directory, "redis-values");
    const result = spawnSync("bash", ["run-check.sh"], {
      cwd: directory,
      env: { ...env, REDIS_TEST_RESULT: resultFile },
      stdio: "ignore",
    });
    if (result.status !== 0) {
      throw new Error(`Redis deployer test failed: ${result.status}`);
    }
    expect(readFileSync(resultFile, "utf8").trim().split("\n")).toEqual([
      expectedMemory,
      expectedPolicy,
    ]);
  },
);
