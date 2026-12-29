import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { MiddlewareHandler } from "hono";
import { Middleware as RbacModuleRequestSubjectIsOwnerMiddleware } from "../request-subject-is-owner";
import type { FindServiceProps } from "@sps/shared-backend-api";
import type { IModel as ISubjectsToSocialModuleProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/sdk/model";
import type { IModel as ISocialModuleProfile } from "@sps/social/models/profile/sdk/model";
import {
  getHttpErrorType,
  readRbacSecret,
  rbacSecretMatches,
} from "@sps/backend-utils";

export interface IMiddlewareGeneric {
  requireJwt?: boolean;
  activeProfileOnly?: boolean;
  personalProfileOnly?: boolean;
  activeSubjectId?: (token: string) => Promise<string | undefined | null>;
}

interface IService {
  module: {
    subjectsToSocialModuleProfiles: {
      find(
        props: FindServiceProps,
      ): Promise<
        Pick<ISubjectsToSocialModuleProfiles, "subjectId" | "variant">[]
      >;
    };
  };
  modules: {
    social: {
      profile: {
        findById(props: {
          id: string;
        }): Promise<Pick<ISocialModuleProfile, "variant"> | null>;
      };
    };
  };
}

export class Middleware {
  constructor(private readonly service: IService) {}

  init(options?: IMiddlewareGeneric): MiddlewareHandler<any, any, {}> {
    const checkOwner = new RbacModuleRequestSubjectIsOwnerMiddleware().init(
      options,
    );
    return createMiddleware(async (c, next) => {
      await checkOwner(c, async () => {
        try {
          const id = c.req.param("id");

          if (!id) {
            throw new Error("Validation error. No id provided");
          }

          const socialModuleProfileId = c.req.param("socialModuleProfileId");

          if (!socialModuleProfileId) {
            throw new Error(
              "Validation error. No socialModuleProfileId provided",
            );
          }

          const chatIdentity =
            options?.activeProfileOnly &&
            (options.requireJwt || !rbacSecretMatches(readRbacSecret(c)));
          const uniqueOwner = options?.personalProfileOnly || chatIdentity;
          const subjectsToSocialModuleProfiles =
            await this.service.module.subjectsToSocialModuleProfiles.find({
              params: {
                filters: {
                  and: [
                    ...(!uniqueOwner
                      ? [
                          {
                            column: "subjectId",
                            method: "eq" as const,
                            value: id,
                          },
                        ]
                      : []),
                    {
                      column: "socialModuleProfileId",
                      method: "eq",
                      value: socialModuleProfileId,
                    },
                  ],
                },
                limit: 2,
              },
            });

          if (!subjectsToSocialModuleProfiles?.length) {
            throw new Error(
              "Not found error. Requested subjects-to-social-module-profiles not found",
            );
          }

          if (subjectsToSocialModuleProfiles.length > 1) {
            if (chatIdentity) {
              throw new Error(
                "Not Found error. This chat identity is unavailable",
              );
            }
            throw new Error(
              "Validation error. Requested subjects-to-social-module-profiles have more than 1 entity",
            );
          }

          const socialModuleProfile =
            await this.service.modules.social.profile.findById({
              id: socialModuleProfileId,
            });

          if (!socialModuleProfile) {
            throw new Error(
              "Not found error. Requested social-module profile not found",
            );
          }

          if (
            options?.activeProfileOnly &&
            (subjectsToSocialModuleProfiles[0].variant === "hidden" ||
              socialModuleProfile.variant === "hidden")
          ) {
            throw new Error("Not Found error. The profile is unavailable");
          }

          if (
            uniqueOwner &&
            (subjectsToSocialModuleProfiles[0].subjectId !== id ||
              !(chatIdentity ? ["default", "telegram"] : ["default"]).includes(
                subjectsToSocialModuleProfiles[0].variant,
              ) ||
              !["default", "telegram"].includes(socialModuleProfile.variant))
          ) {
            throw new Error("Not found error. Personal profile is unavailable");
          }
          return next();
        } catch (error: any) {
          const { status, message, details } = getHttpErrorType(error);
          throw new HTTPException(status, { message, cause: details });
        }
      });
    });
  }
}
