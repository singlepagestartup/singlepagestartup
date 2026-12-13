import { createHash } from "node:crypto";
import { parse } from "yaml";
import {
  generateStaticParams,
  GET as getSkill,
  HEAD as headSkill,
} from "../[skill]/SKILL.md/route";
import { GET, HEAD } from "./route";

it("advertises the same artifact bytes, public metadata, and route names it serves", async () => {
  const index = GET();
  expect(index.status).toBe(200);
  expect(index.headers.get("content-type")).toMatch(/^application\/json\b/);
  expect(index.headers.get("access-control-allow-origin")).toBe("*");
  expect(index.headers.get("set-cookie")).toBeNull();
  expect(HEAD().body).toBeNull();

  const discovery = await index.json();
  expect(discovery.$schema).toBe(
    "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  );
  expect(discovery.skills).not.toHaveLength(0);
  expect(generateStaticParams()).toEqual(
    discovery.skills.map(({ name }: { name: string }) => ({ skill: name })),
  );

  for (const { name, type, description, url, digest } of discovery.skills) {
    expect(name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(name.length).toBeLessThanOrEqual(64);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
    expect(type).toBe("skill-md");
    expect(url).toBe(`/.well-known/agent-skills/${name}/SKILL.md`);

    const request = new Request(new URL(url, "https://project.example"));
    const context = { params: Promise.resolve({ skill: name }) };
    const result = await getSkill(request, context);
    const head = await headSkill(request, context);
    expect(result.status).toBe(200);
    expect(result.headers.get("content-type")).toMatch(/^text\/markdown\b/);
    expect(result.headers.get("set-cookie")).toBeNull();
    expect(head.status).toBe(200);
    expect(head.headers.get("content-type")).toBe(
      result.headers.get("content-type"),
    );
    expect(head.body).toBeNull();

    const bytes = Buffer.from(await result.arrayBuffer());
    expect(digest).toBe(
      `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
    );
    const frontMatter = /^---\n([\s\S]+?)\n---\n/.exec(bytes.toString("utf8"));
    expect(frontMatter).not.toBeNull();
    expect(parse(frontMatter![1])).toEqual({ name, description });
    if (name === "read-public-site") {
      expect(bytes.toString("utf8")).toContain("/.well-known/search?q={query}");
      expect(bytes.toString("utf8")).toContain("Accept: text/markdown");
    }
  }
});

it.each(["unknown-skill", "constructor"])(
  "returns 404 for %s",
  async (skill) => {
    const request = new Request(
      `https://project.example/.well-known/agent-skills/${skill}/SKILL.md`,
    );
    const context = { params: Promise.resolve({ skill }) };
    expect((await getSkill(request, context)).status).toBe(404);
    expect((await headSkill(request, context)).status).toBe(404);
  },
);
