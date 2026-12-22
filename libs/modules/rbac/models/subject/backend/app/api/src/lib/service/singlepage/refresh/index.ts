import {
  RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS,
  RBAC_JWT_SECRET,
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS,
} from "@sps/shared-utils";
import { signJwt, verifyJwt } from "@sps/backend-utils";
import type { IConstructorProps as IMeProps } from "../me";
import { isRbacSubjectTokenRevoked } from "@sps/rbac/models/subject/sdk/model";
import { IExecuteProps as IRecordActivityExecuteProps } from "../record-activity";

export type IExecuteProps = {
  refresh: string;
};

export interface IConstructorProps {
  findById: IMeProps["findById"];
  recordActivity: (props: IRecordActivityExecuteProps) => Promise<boolean>;
}

/**
 * Exchanges a refresh token for a new token pair. Only a refresh token is
 * accepted, and only while its subject has not logged out since it was signed.
 */
export class Service {
  findById: IMeProps["findById"];
  recordActivity: IConstructorProps["recordActivity"];

  constructor(props: IConstructorProps) {
    this.findById = props.findById;
    this.recordActivity = props.recordActivity;
  }

  async execute(
    props: IExecuteProps,
  ): Promise<{ jwt: string; refresh: string }> {
    if (!RBAC_JWT_SECRET) {
      throw new Error(
        "Configuration error. RBAC_JWT_SECRET is not defined in the service",
      );
    }

    const decoded = await verifyJwt(props.refresh, RBAC_JWT_SECRET, {
      type: "refresh",
    });

    const subjectId = decoded.subject?.["id"];

    if (!subjectId) {
      throw new Error("Not Found error. No subject provided in the token");
    }

    const subject = await this.activeSubject(subjectId, decoded.iat);
    await this.recordActivity({ subject });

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

    // Logout can race the activity write or signing. Check the original
    // issue time again before releasing a potentially newer pair.
    await this.activeSubject(subjectId, decoded.iat);
    return { jwt: jwtToken, refresh: refreshToken };
  }

  private async activeSubject(id: string, issuedAt?: number) {
    const subject = await this.findById({ id });
    if (!subject) {
      throw new Error("Authentication error. Subject not found");
    }
    if (isRbacSubjectTokenRevoked({ subject, issuedAt })) {
      throw new Error("Authentication error. Token revoked");
    }
    return subject;
  }
}
