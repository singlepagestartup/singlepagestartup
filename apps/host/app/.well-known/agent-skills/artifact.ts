import { agentSkills } from "@sps/shared-configuration";

export const cacheControl = "public, max-age=0, must-revalidate";

export const artifacts = new Map(
  Object.entries(agentSkills).flatMap(([name, skill]) => {
    if (!skill) return [];

    const markdown = [
      "---",
      `name: ${JSON.stringify(name)}`,
      `description: ${JSON.stringify(skill.description)}`,
      "---",
      "",
      skill.body,
    ].join("\n");
    return [[name, { description: skill.description, markdown }] as const];
  }),
);
