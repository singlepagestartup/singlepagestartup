import {
  getHttpErrorType,
  getPrivateAIChatSkillProfileId,
  storeEmployeeSkillCommand,
  storeEmployeeSkillSlug,
} from "@sps/backend-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../../service";
import {
  normalizeSkillPayload,
  parseRequestBody,
  requireParam,
} from "./helpers";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const socialModuleSkillId = requireParam(c, "socialModuleSkillId");
      const body = await parseRequestBody(c);
      const payload = normalizeSkillPayload(body);
      const profileId = requireParam(c, "targetSocialModuleProfileId");
      const { skill, profilesToSkills } = this.service.modules.social;
      await skill.lockRecord(socialModuleSkillId);
      const currentSkill = await skill.findById({ id: socialModuleSkillId });
      if (!currentSkill?.id || currentSkill.variant === "hidden") {
        throw new Error("Not found error. Requested skill not found");
      }
      const employee = Boolean(c.get("storeEmployeeTrainingStoreId"));
      const filter = {
        params: {
          filters: {
            and: [
              {
                column: "skillId",
                method: "eq" as const,
                value: socialModuleSkillId,
              },
            ],
          },
          limit: 2,
        },
      };
      const links = await profilesToSkills.find(filter);
      if (
        links.length !== 1 ||
        !(await profilesToSkills.lockRecord(links[0].id))
      ) {
        throw new Error(
          "Permission error. Shared skills cannot be edited from this profile",
        );
      }
      const current = await profilesToSkills.find(filter);
      if (
        current.length !== 1 ||
        current[0].id !== links[0].id ||
        current[0].variant !== "owner" ||
        current[0].profileId !== profileId ||
        current[0].skillId !== socialModuleSkillId
      ) {
        throw new Error(
          "Permission error. Only this profile's own skills can be edited",
        );
      }
      const owner = getPrivateAIChatSkillProfileId(currentSkill.slug);
      let slug = payload.slug;
      if (employee) {
        if (!profileId || owner !== profileId) {
          throw new Error(
            "Forbidden error. Only this employee's private skills can be edited",
          );
        }
        if (
          storeEmployeeSkillCommand(currentSkill.slug) !== currentSkill.slug
        ) {
          slug = storeEmployeeSkillSlug(profileId, slug);
        } else if (slug !== currentSkill.slug) {
          throw new Error(
            "Validation error. A private skill's command cannot be renamed.",
          );
        }
      }
      if (
        (owner && slug !== currentSkill.slug && !employee) ||
        (getPrivateAIChatSkillProfileId(slug) &&
          getPrivateAIChatSkillProfileId(slug) !== owner)
      ) {
        throw new Error(
          "Validation error. A private skill's command cannot be renamed.",
        );
      }

      const updatedSkill = await this.service.modules.social.skill.update({
        id: socialModuleSkillId,
        data: {
          variant: "private",
          className: currentSkill.className || "",
          title: payload.title,
          slug,
          adminTitle: payload.title,
          description: payload.description,
        },
      });

      const data =
        employee && updatedSkill
          ? {
              ...updatedSkill,
              slug: storeEmployeeSkillCommand(updatedSkill.slug),
            }
          : updatedSkill;
      return c.json({ data });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
