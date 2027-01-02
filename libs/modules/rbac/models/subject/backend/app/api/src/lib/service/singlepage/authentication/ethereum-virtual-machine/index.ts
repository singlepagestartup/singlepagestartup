import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { RegistrationWallet } from "../../../startup/billing/accounts/registration";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import type { SubjectServiceDependencies } from "../../index";
import {
  Challenge,
  type ISignedMessage,
} from "../../../startup/authentication/ethereum-virtual-machine/challenge";
import {
  RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { api as roleApi } from "@sps/rbac/models/role/sdk/server";
import { signJwt } from "@sps/backend-utils";
import { api as subjectsToRolesApi } from "@sps/rbac/relations/subjects-to-roles/sdk/server";
import { api as identityApi } from "@sps/rbac/models/identity/sdk/server";
import { api as subjectsToIdentitiesApi } from "@sps/rbac/relations/subjects-to-identities/sdk/server";
import { api } from "@sps/rbac/models/subject/sdk/server";

export interface IExecuteProps {
  data: ISignedMessage;
  roles?: [{ slug: string }];
}

export class Service {
  constructor(
    readonly service: SubjectServiceDependencies<
      | "isAuthorizedService"
      | "findById"
      | "repository"
      | "billingModuleWalletCreate"
      | "billingModuleWalletIdServicingStart"
    >,
  ) {}

  get challenge() {
    return new Challenge(this.service);
  }

  async link(subjectId: string, data: ISignedMessage & { provider: string }) {
    if (
      !subjectId ||
      !["ethereum-virtual-machine", "ethereum_virtual_machine"].includes(
        data?.provider,
      )
    ) {
      throw new Error("Validation error. Invalid provider or owner");
    }
    await this.challenge.verify(data, subjectId);
    const account = data.address.toLowerCase();
    const provider = "ethereum_virtual_machine";
    const identities = await this.service.module.identity.find({
      params: {
        filters: {
          and: [
            { column: "provider", method: "eq", value: provider },
            { column: "account", method: "eq", value: account },
          ],
        },
      },
    });
    if (identities?.length) {
      throw new Error("Validation error. Account already exists");
    }

    return withConsistencyTransaction(this.service.repository.db, async () => {
      const identity = await this.service.module.identity.create({
        data: { account, provider },
      });
      await this.service.module.subjectsToIdentities.create({
        data: { identityId: identity.id, subjectId },
      });
      return this.service.findById({ id: subjectId });
    });
  }

  async execute(props: IExecuteProps) {
    await this.challenge.verify(props.data);
    const { address } = props.data;

    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }

    if (!RBAC_JWT_SECRET) {
      throw new Error(
        "Configuration error. RBAC_JWT_SECRET is not defined in the service",
      );
    }

    const identities = await identityApi.find({
      params: {
        filters: {
          and: [
            {
              column: "provider",
              method: "eq",
              value: "ethereum_virtual_machine",
            },
            {
              column: "account",
              method: "eq",
              value: address.toLowerCase(),
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!identities?.length) {
      const identity = await identityApi.create({
        data: {
          account: address.toLowerCase(),
          provider: "ethereum_virtual_machine",
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });

      const subject = await api.create({
        data: {
          name: identity.account,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });

      const subjectsToIdentities = await subjectsToIdentitiesApi.create({
        data: {
          identityId: identity.id,
          subjectId: subject.id,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });

      const rolesFilters = props.roles?.length
        ? [
            {
              column: "slug",
              method: "inArray",
              value: props.roles?.map((role) => role.slug),
            },
          ]
        : [];

      const roles = await roleApi.find({
        params: {
          filters: {
            and: [
              ...rolesFilters,
              {
                column: "availableOnRegistration",
                method: "eq",
                value: "true",
              },
            ],
          },
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            "Cache-Control": "no-store",
          },
        },
      });

      if (!roles?.length) {
        throw new Error("Not Found error. No roles found");
      }

      for (const role of roles) {
        const subjectsToRoles = await subjectsToRolesApi.create({
          data: {
            roleId: role.id,
            subjectId: subject.id,
          },
          options: {
            headers: {
              "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            },
          },
        });
      }
      await new RegistrationWallet(this.service).execute(subject.id);
    }

    const finalIdentities = await identityApi.find({
      params: {
        filters: {
          and: [
            {
              column: "provider",
              method: "eq",
              value: "ethereum_virtual_machine",
            },
            {
              column: "account",
              method: "eq",
              value: address.toLowerCase(),
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!finalIdentities?.length) {
      throw new Error("Not Found error. No identities found");
    }

    if (finalIdentities.length > 1) {
      throw new Error("Validation error. Multiple identities found");
    }

    const identity = finalIdentities[0];

    const subjectsToIdentities = await subjectsToIdentitiesApi.find({
      params: {
        filters: {
          and: [
            {
              column: "identityId",
              method: "eq",
              value: identity.id,
            },
            {
              column: "variant",
              method: "notInArray",
              value: [...providerIdentityRelationVariants],
            },
          ],
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!subjectsToIdentities?.length) {
      throw new Error(
        "Not Found error. No authentications subjects associated with this identity",
      );
    }

    const subject = await api.findById({
      id: subjectsToIdentities[0].subjectId,
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          "Cache-Control": "no-store",
        },
      },
    });

    if (!subject) {
      throw new Error("Not Found error. No subject found");
    }

    const jwtToken = await signJwt(
      {
        subjectId: subject.id,
        type: "access",
        lifetimeInSeconds: RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    const refreshToken = await signJwt(
      {
        subjectId: subject.id,
        type: "refresh",
        lifetimeInSeconds: RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS,
      },
      RBAC_JWT_SECRET,
    );

    return { jwt: jwtToken, refresh: refreshToken };
  }
}
