import { createHash } from "node:crypto";
import { artifacts, cacheControl } from "../artifact";

export const dynamic = "force-static";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": cacheControl,
  "Content-Type": "application/json; charset=utf-8",
};

export function GET() {
  return Response.json(
    {
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: Array.from(artifacts, ([name, { description, markdown }]) => ({
        name,
        type: "skill-md",
        description,
        url: `/.well-known/agent-skills/${name}/SKILL.md`,
        digest: `sha256:${createHash("sha256").update(markdown).digest("hex")}`,
      })),
    },
    { headers },
  );
}

export function HEAD() {
  return new Response(null, { headers });
}
