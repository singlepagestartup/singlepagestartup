import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { IRepository } from "@sps/shared-backend-api";
import {
  RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { api as identityApi } from "@sps/rbac/models/identity/sdk/server";
import { api as subjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import type { Service as SubjectService } from "../../index";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { Service as Registration } from "../../../startup/authentication/email-and-password/registration";
import { signJwt } from "@sps/backend-utils";

export type IExecuteProps = {
  data: {
    login: string;
    password: string;
    challengeId?: string;
    code?: string;
    purpose?: "registration" | "add-password";
  };
} & (IRegistrationDTO | IAuthenticationDTO);

export interface IRegistrationDTO {
  type: "registration";
  roles: { slug: string }[];
  subjectId?: string;
}

export interface IAuthenticationDTO {
  type: "authentication";
}

export type IDTO = IExecuteProps;

export class Service {
  repository: IRepository;

  constructor(
    repository: IRepository,
    private readonly owner?: SubjectService,
  ) {
    this.repository = repository;
  }

  async execute(
    props: IExecuteProps,
  ): Promise<{ jwt: string; refresh: string }> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }

    if (!RBAC_JWT_SECRET) {
      throw new Error(
        "Configuration error. RBAC_JWT_SECRET is not defined in the service",
      );
    }

    let subjectId: string;
    if (props.type === "registration") {
      if (!this.owner) {
        throw new Error(
          "Configuration error. Registration requires the Subject service",
        );
      }
      subjectId = await new Registration(this.owner).register(props);
    } else {
      subjectId = await this.authenticate(props);
    }

    const jwtToken = await signJwt(
      {
        subjectId,
        type: "access",
        lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    const refreshToken = await signJwt(
      {
        subjectId,
        type: "refresh",
        lifetimeInSeconds: RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    return { jwt: jwtToken, refresh: refreshToken };
  }

  private async authenticate(props: IExecuteProps & IAuthenticationDTO) {
    const options = {
      headers: {
        "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY!,
        "Cache-Control": "no-store",
      },
    };
    const identity = await identityApi.emailAndPassword({
      data: {
        login: props.data.login,
        password: props.data.password,
        type: "authentication",
      },
      options,
    });
    if (!identity) {
      throw new Error("Authentication error. Invalid credentials");
    }
    const links = await subjectsToIdentitiesApi.find({
      params: {
        filters: {
          and: [
            { column: "identityId", method: "eq", value: identity.id },
            {
              column: "variant",
              method: "notInArray",
              value: [...providerIdentityRelationVariants],
            },
          ],
        },
      },
      options,
    });
    if (!links?.length) {
      throw new Error(
        "Not Found error. No authentications subjects associated with this identity",
      );
    }
    const subject = await api.findById({ id: links[0].subjectId, options });
    if (!subject) {
      throw new Error("Not Found error. No subject found");
    }
    return subject.id;
  }
}
