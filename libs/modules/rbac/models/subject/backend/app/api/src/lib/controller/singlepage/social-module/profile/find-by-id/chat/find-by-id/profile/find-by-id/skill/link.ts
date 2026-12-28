import {
  getHttpErrorType,
  getPrivateAIChatSkillProfileId,
} from "@sps/backend-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../../service";
import { visibleSkillIds, findProfileSkillIds, requireParam } from "./helpers";

export class Handler {
  constructor(readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const targetSocialModuleProfileId = requireParam(
        c,
        "targetSocialModuleProfileId",
      );
      const socialModuleSkillId = requireParam(c, "socialModuleSkillId");
      await this.service.modules.social.skill.lockRecord(socialModuleSkillId);
      const skill = await this.service.modules.social.skill.findById({
        id: socialModuleSkillId,
      });

      if (!skill?.id || (skill.variant && skill.variant !== "default")) {
        throw new Error("Not found error. Requested skill not found");
      }
      const privateSkillProfileId = getPrivateAIChatSkillProfileId(skill.slug);
      if (
        privateSkillProfileId &&
        privateSkillProfileId !== targetSocialModuleProfileId
      )
        throw new Error(
          "Authorization error. This private skill belongs to another profile.",
        );

      const readable = await visibleSkillIds(this.service, c.req.param("id"), [
        socialModuleSkillId,
      ]);
      if (!readable.has(socialModuleSkillId)) {
        throw new Error("Not Found error. Skill is unavailable");
      }
      const relations = await this.service.modules.social.profilesToSkills.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "profileId",
                  method: "eq",
                  value: targetSocialModuleProfileId,
                },
                { column: "skillId", method: "eq", value: socialModuleSkillId },
              ],
            },
            limit: 1,
          },
        },
      );

      if (!relations?.length) {
        const linkedIds = await findProfileSkillIds({
          service: this.service,
          targetSocialModuleProfileId,
        });
        await this.service.modules.social.profilesToSkills.create({
          data: {
            variant: "default",
            className: "",
            orderIndex: linkedIds.length,
            profileId: targetSocialModuleProfileId,
            skillId: socialModuleSkillId,
          },
        });
      }

      return c.json({ data: skill });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
