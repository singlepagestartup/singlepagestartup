import { z } from "zod";
import type { Service as SubjectService } from "../../index";
import { Service as GoogleAccount } from "../../../startup/authentication/oauth/google-account";
import type { ILinkProof } from "./google-account";
import { IRepository } from "@sps/shared-backend-api";
import {
  API_SERVICE_URL,
  RBAC_JWT_SECRET,
  RBAC_OAUTH_GOOGLE_CLIENT_ID,
  RBAC_OAUTH_GOOGLE_REDIRECT_URI,
  RBAC_OAUTH_STATE_LIFETIME_IN_SECONDS,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { api as rbacActionApi } from "@sps/rbac/models/action/sdk/server";
import { api as rbacSubjectsToActionsApi } from "@sps/rbac/relations/subjects-to-actions/sdk/server";
import { verifyJwt } from "@sps/backend-utils";
import { isRbacSubjectTokenRevoked } from "@sps/rbac/models/subject/sdk/model";
import { getHostRedirectOrigins, resolveRedirectTarget } from "./utils";

export type IExecuteProps = {
  provider: string;
  authorization?: string;
  data?: {
    flow?: "signin" | "link";
    redirectTo?: string;
    identityId?: string;
    verificationId?: string;
  };
};

export type IResult = {
  state: string;
  authorizationUrl: string;
};

export class Service {
  repository: IRepository;

  constructor(
    repository: IRepository,
    private readonly owner?: SubjectService,
  ) {
    this.repository = repository;
  }

  async execute(props: IExecuteProps): Promise<IResult> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }

    if (props.provider !== "google") {
      throw new Error("Validation error. Unsupported oauth provider");
    }

    if (!RBAC_OAUTH_GOOGLE_CLIENT_ID) {
      throw new Error(
        "Configuration error. RBAC_OAUTH_GOOGLE_CLIENT_ID not set",
      );
    }

    const flow = props.data?.flow || "signin";
    if (!["signin", "link"].includes(flow)) {
      throw new Error("Validation error. Invalid oauth flow");
    }

    const source = await this.getSourceSession(props.authorization);
    const sourceSubjectId = source?.id;

    if (flow === "link" && !sourceSubjectId) {
      throw new Error(
        "Validation error. Link flow requires authenticated subject",
      );
    }

    let linkProof: ILinkProof | undefined;
    if (flow === "link") {
      const identityId = z.uuid().safeParse(props.data?.identityId);
      const verificationId = z.uuid().safeParse(props.data?.verificationId);
      if (
        !this.owner ||
        !source ||
        !identityId.success ||
        !verificationId.success ||
        typeof source.issuedAt !== "number" ||
        typeof source.expiresAt !== "number"
      ) {
        throw new Error(
          "Validation error. Verify your current email before connecting Google",
        );
      }
      linkProof = {
        identityId: identityId.data,
        verificationId: verificationId.data,
        issuedAt: source.issuedAt,
        expiresAt: source.expiresAt,
      };
      const verifiedEmail = await new GoogleAccount(this.owner).checkLink(
        source.id,
        linkProof,
      );
      if (!verifiedEmail) {
        throw new Error(
          "Validation error. Verify your current email before connecting Google",
        );
      }
    }

    const oauthStateAction = await rbacActionApi.create({
      data: {
        expiresAt: new Date(
          Date.now() + RBAC_OAUTH_STATE_LIFETIME_IN_SECONDS * 1000,
        ),
        payload: {
          type: "oauth-state",
          oauth: {
            provider: props.provider,
            flow,
            linkProof,
            sourceSubjectId: sourceSubjectId || null,
            // Validated here as well as at the callback, so a target that will
            // never be honoured is not carried around in the database.
            redirectTo: this.normalizeRedirectPath(props.data?.redirectTo),
            consumedAt: null,
          },
        },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    if (sourceSubjectId) {
      await rbacSubjectsToActionsApi.create({
        data: {
          subjectId: sourceSubjectId,
          actionId: oauthStateAction.id,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });
    }

    const authorizationUrl = this.buildGoogleAuthorizationUrl({
      state: oauthStateAction.id,
    });

    return {
      state: oauthStateAction.id,
      authorizationUrl,
    };
  }

  protected normalizeRedirectPath(path?: unknown) {
    return resolveRedirectTarget({
      target: path,
      allowedOrigins: this.getAllowedRedirectOrigins(),
    });
  }

  /**
   * The origins a redirect may land on. A project that signs in on one origin
   * and returns to another overrides this one method in `service/startup`.
   */
  protected getAllowedRedirectOrigins() {
    return getHostRedirectOrigins();
  }

  /**
   * The subject a signed-in caller links the provider identity to. Only an
   * access token counts, and only while its subject exists and has not logged
   * out since the token was signed; anything else starts the flow without a
   * source subject.
   */
  protected async getSourceSession(authorization?: string) {
    if (!authorization || !RBAC_JWT_SECRET) {
      return undefined;
    }

    try {
      const decoded = await verifyJwt(authorization, RBAC_JWT_SECRET, {
        type: "access",
      });
      const subjectId = decoded?.subject?.["id"];

      if (typeof subjectId !== "string") {
        return undefined;
      }

      const subject = await this.repository.findFirstByField("id", subjectId);

      if (
        !subject ||
        isRbacSubjectTokenRevoked({ subject, issuedAt: decoded.iat })
      ) {
        return undefined;
      }

      return { id: subjectId, issuedAt: decoded.iat, expiresAt: decoded.exp };
    } catch (error) {
      return undefined;
    }
  }

  protected buildGoogleAuthorizationUrl(props: { state: string }) {
    const redirectUri =
      RBAC_OAUTH_GOOGLE_REDIRECT_URI ||
      `${API_SERVICE_URL}/api/rbac/subjects/authentication/oauth/google/callback`;

    const params = new URLSearchParams({
      client_id: RBAC_OAUTH_GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state: props.state,
      prompt: "select_account",
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
}
