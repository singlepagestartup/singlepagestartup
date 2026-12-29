import type { IModel as ISocialModuleSkill } from "@sps/social/models/skill/sdk/model";
import {
  getHttpErrorType,
  getPrivateAIChatSkillProfileId,
  storeEmployeeSkillCommand,
} from "@sps/backend-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../../service";
import {
  visibleSkillIds,
  findProfileSkills,
  parsePagination,
  requireParam,
} from "./helpers";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const targetSocialModuleProfileId = requireParam(
        c,
        "targetSocialModuleProfileId",
      );
      const { limit, offset = 0 } = parsePagination(c);
      const employee = Boolean(c.get("storeEmployeeTrainingStoreId"));
      const linked: ISocialModuleSkill[] = [];
      const batchSize = 50;
      // A hidden or revoked skill consumes no space in the visible page.
      for (let start = 0; ; start += batchSize) {
        const links = await findProfileSkills({
          service: this.service,
          targetSocialModuleProfileId,
          limit: batchSize,
          offset: start,
        });
        linked.push(
          ...(await this.visibleSkills(
            links,
            targetSocialModuleProfileId,
            c.req.param("id"),
          )),
        );
        if (
          links.length < batchSize ||
          (limit !== undefined && linked.length >= offset + limit)
        )
          break;
      }
      const page = linked.slice(
        offset,
        limit === undefined ? undefined : offset + limit,
      );
      const data = employee
        ? page.map((skill) => ({
            ...skill,
            slug: storeEmployeeSkillCommand(skill.slug),
          }))
        : page;
      return c.json({ data });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async visibleSkills(
    links: Awaited<ReturnType<typeof findProfileSkills>>,
    targetSocialModuleProfileId: string,
    subjectId?: string,
  ) {
    const skillIds = links.map(({ skillId }) => skillId);
    const owned = new Set(
      links
        .filter(({ variant }) => variant === "owner")
        .map(({ skillId }) => skillId),
    );
    if (!skillIds.length) {
      return [];
    }

    const skills = await this.service.modules.social.skill.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: skillIds,
            },
          ],
        },
      },
    });
    const skillsById = new Map(
      (skills || []).map((skill) => [skill.id, skill]),
    );
    const readable = await visibleSkillIds(
      this.service,
      subjectId,
      skillIds.filter((id) => !owned.has(id)),
    );
    return skillIds.flatMap((skillId) => {
      const skill = skillsById.get(skillId);
      if (!skill || skill.variant === "hidden") return [];
      const reserved = getPrivateAIChatSkillProfileId(skill.slug);
      if (reserved && reserved !== targetSocialModuleProfileId) return [];
      if (owned.has(skillId)) return [skill];
      return readable.has(skillId) &&
        (!skill.variant || skill.variant === "default")
        ? [skill]
        : [];
    });
  }
}
