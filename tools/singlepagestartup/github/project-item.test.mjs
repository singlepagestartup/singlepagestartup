/**
 * BDD Suite: GitHub Project issue lookup
 * Given a newly created issue absent from the Project list
 * When workflow helpers read its membership and status
 * Then they use the exact issue's unarchived membership in the configured Project
 * and reject duplicate, mismatched, or unverifiable memberships.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const issueUrl = "https://github.com/example/framework/issues/376";

function membership(overrides = {}) {
  return {
    id: "PVTI_expected",
    isArchived: false,
    project: {
      number: 2,
      owner: { __typename: "Organization", login: "example" },
    },
    fieldValueByName: { name: "Research Needed" },
    ...overrides,
  };
}

function page(nodes, hasNextPage = false, endCursor = null) {
  return {
    data: {
      repository: {
        issue: {
          url: issueUrl,
          number: 376,
          projectItems: { nodes, pageInfo: { hasNextPage, endCursor } },
        },
      },
    },
  };
}

function lookup({
  items = [],
  pages = [page([membership()])],
  status = false,
  addUrl,
  projectType = "organization",
  artifacts = {},
  origin,
  targetRepo = "example/framework",
} = {}) {
  const directory = mkdtempSync(path.join(os.tmpdir(), "sps-project-lookup-"));
  try {
    const helpers = path.join(directory, ".claude/helpers");
    mkdirSync(helpers, { recursive: true });
    for (const file of [
      "add_issue_to_project.sh",
      "get_issue_status.sh",
      "get_project_item_id.sh",
      "validate_project_context.sh",
    ]) {
      copyFileSync(
        path.join(repositoryRoot, ".claude/helpers", file),
        path.join(helpers, file),
      );
    }
    symlinkSync(
      path.join(repositoryRoot, "tools"),
      path.join(directory, "tools"),
      "dir",
    );
    const configDirectory = path.join(directory, "apps/studio/workspace/utils");
    mkdirSync(configDirectory, { recursive: true });
    writeFileSync(
      path.join(configDirectory, "config.yaml"),
      "default_layer: startup\nrepository_layers:\n  example/framework: singlepage\n",
    );
    if (origin) {
      for (const args of [
        ["init", "-q"],
        ["config", "remote.origin.url", origin],
      ]) {
        const result = spawnSync("git", args, {
          cwd: directory,
          encoding: "utf8",
        });
        assert.equal(result.status, 0, result.stderr);
      }
    }
    const [targetOwner, targetName] = targetRepo.split("/");
    writeFileSync(
      path.join(helpers, "load_config.sh"),
      `
TARGET_REPO=${targetRepo}
export -n TARGET_REPO
export TARGET_REPO_FULL_NAME="$TARGET_REPO" TARGET_REPO_OWNER=${targetOwner} TARGET_REPO_NAME=${targetName}
export GITHUB_OWNER=example GITHUB_PROJECT_NUMBER=2 GITHUB_PROJECT_OWNER_TYPE=${projectType} GITHUB_PROJECT_CLI_OWNER=example
    gh_retry() { node "$PWD/mock-gh.mjs" "$@"; }
`,
    );
    writeFileSync(
      path.join(directory, "responses.json"),
      JSON.stringify({ items, pages }),
    );
    writeFileSync(path.join(directory, "calls.json"), "[]");
    writeFileSync(
      path.join(directory, "mock-gh.mjs"),
      `
import { readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const calls = JSON.parse(readFileSync("calls.json"));
calls.push(args);
writeFileSync("calls.json", JSON.stringify(calls));
const responses = JSON.parse(readFileSync("responses.json"));
if (args[0] === "project" && args[1] === "item-list") {
  console.log(JSON.stringify({ items: responses.items }));
} else if (args[0] === "project" && args[1] === "item-add") {
  process.exit(0);
} else if (args[0] === "api" && args[1] === "graphql") {
  const index = calls.filter(call => call[0] === "api").length - 1;
  const page = responses.pages[index];
  if (page === undefined) process.exit(9);
  console.log(typeof page === "string" ? page : JSON.stringify(page));
} else { process.exit(9); }
`,
    );
    for (const [artifact, contents] of Object.entries(artifacts)) {
      const location = path.join(
        directory,
        "thoughts/shared",
        artifact,
        "ISSUE-376.md",
      );
      mkdirSync(path.dirname(location), { recursive: true });
      writeFileSync(location, contents);
    }
    const lookupScript = status
      ? "get_issue_status.sh"
      : "get_project_item_id.sh";
    const command =
      addUrl === undefined
        ? [path.join(helpers, lookupScript), "376"]
        : [path.join(helpers, "add_issue_to_project.sh"), "376", addUrl];
    const result = spawnSync("bash", command, {
      cwd: directory,
      encoding: "utf8",
    });
    return {
      ...result,
      calls: JSON.parse(readFileSync(path.join(directory, "calls.json"))),
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function listedItem(overrides = {}) {
  return {
    id: "PVTI_listed",
    repository: "https://github.com/example/framework",
    content: { type: "Issue", number: 376, url: issueUrl },
    status: "Plan in Progress",
    ...overrides,
  };
}

test("preserves ID and status lookup from the Project list without fallback", () => {
  for (const status of [false, true]) {
    const result = lookup({ items: [listedItem()], status });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout.trim(),
      status ? "Plan in Progress" : "PVTI_listed",
    );
    assert.equal(result.calls.length, 1);
  }
});

test("recovers the newly created issue and status through direct membership", () => {
  for (const status of [false, true]) {
    const result = lookup({ status });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout.trim(),
      status ? "Research Needed" : "PVTI_expected",
    );
    assert.deepEqual(result.calls[1].slice(-6), [
      "-f",
      "owner=example",
      "-f",
      "repo=framework",
      "-F",
      "issue=376",
    ]);
  }
});

test("ignores the same issue number from another repository in the list", () => {
  const result = lookup({
    items: [
      listedItem({
        repository: "https://github.com/other/framework",
        content: {
          type: "Issue",
          number: 376,
          url: "https://github.com/other/framework/issues/376",
        },
      }),
    ],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PVTI_expected");
  assert.equal(result.calls.length, 2);
});

test("rejects archived, wrong owner, wrong owner type, and wrong Project memberships", () => {
  const mismatches = [
    membership({ isArchived: true }),
    membership({
      project: {
        number: 3,
        owner: { __typename: "Organization", login: "example" },
      },
    }),
    membership({
      project: {
        number: 2,
        owner: { __typename: "Organization", login: "other" },
      },
    }),
    membership({
      project: { number: 2, owner: { __typename: "User", login: "example" } },
    }),
  ];
  for (const item of mismatches) {
    const result = lookup({ pages: [page([item])] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /not found/);
    assert.equal(result.stdout, "");
  }
});

test("supports user-owned Projects and unset status", () => {
  const result = lookup({
    projectType: "user",
    status: true,
    pages: [
      page([
        membership({
          project: {
            number: 2,
            owner: { __typename: "User", login: "example" },
          },
          fieldValueByName: null,
        }),
      ]),
    ],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "");
});

test("rejects duplicate matches in either response", () => {
  for (const options of [
    { items: [listedItem(), listedItem({ id: "PVTI_duplicate" })] },
    { pages: [page([membership(), membership({ id: "PVTI_duplicate" })])] },
  ]) {
    const result = lookup(options);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Multiple Project items/);
  }
});

test("paginates exact issue memberships and rejects duplicates across pages", () => {
  const result = lookup({
    pages: [page([], true, "cursor1"), page([membership()])],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PVTI_expected");
  assert.deepEqual(result.calls[2].slice(-2), ["-f", "after=cursor1"]);
  const duplicate = lookup({
    pages: [
      page([membership()], true, "cursor1"),
      page([membership({ id: "PVTI_duplicate" })]),
    ],
  });
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /Multiple Project items/);
});

test("rejects missing or non-advancing pagination cursor", () => {
  for (const pages of [
    [page([], true)],
    [page([], true, "cursor1"), page([], true, "cursor1")],
  ]) {
    const result = lookup({ pages });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Could not paginate/);
  }
});

test("fails closed for unavailable, partial, wrong-issue, or malformed responses", () => {
  const wrongIssue = page([membership()]);
  wrongIssue.data.repository.issue.url =
    "https://github.com/other/framework/issues/376";
  for (const response of [
    "",
    "not json",
    { data: { repository: { issue: null } } },
    { ...page([membership()]), errors: [{ message: "denied" }] },
    wrongIssue,
    page([membership({ id: null })]),
  ]) {
    const result = lookup({ pages: [response] });
    assert.notEqual(result.status, 0, JSON.stringify(response));
    assert.equal(result.stdout, "");
  }
});

test("adds only the selected issue to the Project after checking both local records", () => {
  for (const invalid of [
    { addUrl: issueUrl.replace("376", "377") },
    { addUrl: issueUrl.replace("example/", "other/") },
    {
      addUrl: issueUrl,
      artifacts: {
        "processes/singlepage":
          "- Project: `example`, organization Project #2.\n",
        "tickets/singlepage": "- Project: `other`, organization Project #3.\n",
      },
    },
  ]) {
    const result = lookup(invalid);
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.calls, []);
  }
  const added = lookup({ addUrl: issueUrl });
  assert.equal(added.status, 0, added.stderr);
  assert.deepEqual(added.calls, [
    ["project", "item-add", "2", "--owner", "example", "--url", issueUrl],
  ]);
});

test("validates local Project artifact context before either lookup", () => {
  for (const status of [false, true]) {
    const result = lookup({
      status,
      artifacts: {
        "processes/singlepage":
          "- Project: `other`, organization Project #3.\n",
      },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Refusing to use a mismatched Project/);
    assert.equal(result.calls.length, 0);
  }
});

test("checks the second local artifact even when the first matches the configured Project", () => {
  for (const status of [false, true]) {
    for (const [mismatch, diagnostic] of [
      ["- Project: `example`, organization Project #3.\n", /Project #3/],
      ["- Project: `other`, organization Project #2.\n", /owner 'other'/],
      ["- Project: `example`, user Project #2.\n", /type 'user'/],
    ]) {
      const result = lookup({
        status,
        artifacts: {
          "processes/singlepage":
            "- Project: `example`, organization Project #2.\n",
          "tickets/singlepage": mismatch,
        },
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /tickets\/singlepage\/ISSUE-376\.md/);
      assert.match(result.stderr, diagnostic);
      assert.equal(result.calls.length, 0);
    }
  }
});

test("ignores Project metadata from the other layer and the legacy directory", () => {
  const result = lookup({
    items: [listedItem()],
    artifacts: {
      "tickets/singlepage": "- Project: `example`, organization Project #2.\n",
      "tickets/startup": "- Project: `other`, user Project #3.\n",
      "processes/framework": "- Project: `other`, organization Project #3.\n",
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "PVTI_listed");
  assert.equal(result.calls.length, 1);
});

test("rejects a selected GitHub repository with the local origin's same short name", () => {
  for (const [origin, targetRepo] of [
    ["https://github.com/other/framework.git", "example/framework"],
    ["git@github.com:other/framework.git", "another/framework"],
  ]) {
    const result = lookup({ origin, targetRepo });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /conflicts with local origin/);
    assert.equal(result.calls.length, 0);
  }
});

test("uses the loaded non-exported target to validate the current downstream layer without origin", () => {
  const result = lookup({
    targetRepo: "other/framework",
    artifacts: {
      "tickets/startup": "- Project: `other`, user Project #3.\n",
      "tickets/singlepage": "- Project: `example`, organization Project #2.\n",
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /tickets\/startup\/ISSUE-376\.md/);
  assert.equal(result.calls.length, 0);
});
