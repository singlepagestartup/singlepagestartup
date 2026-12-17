import { IRepository } from "@sps/shared-backend-api";
import type { Service as SubjectService } from "../../index";
import { Service as GoogleAccount } from "../../../startup/authentication/oauth/google-account";
import type { IGoogleProfile, ILinkProof } from "./google-account";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY,
  RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS,
  RBAC_OAUTH_GOOGLE_CLIENT_ID,
  RBAC_OAUTH_GOOGLE_CLIENT_SECRET,
  RBAC_OAUTH_GOOGLE_REDIRECT_URI,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import {
  consumeOauthAction,
  getHostRedirectOrigins,
  hasLiveActionExpiry,
  resolveDefaultRedirectPath,
  resolveRedirectTarget,
} from "./utils";
import { api as rbacActionApi } from "@sps/rbac/models/action/sdk/server";
import { api as rbacSubjectsToActionsApi } from "@sps/rbac/relations/subjects-to-actions/sdk/server";
type TOAuthFlow = "signin" | "link";

type TOAuthStatePayload = {
  type?: string;
  oauth?: {
    provider?: string;
    flow?: TOAuthFlow;
    sourceSubjectId?: string | null;
    linkProof?: ILinkProof;
    redirectTo?: string;
    consumedAt?: string | null;
  };
};

export type IExecuteProps = {
  provider: string;
  state?: string;
  code?: string;
  error?: string;
  errorDescription?: string;
};

export type IResult = {
  redirectUrl: string;
  /**
   * The normalised path the browser is sent to. It is safe to log; the built
   * URL is not, because a project may still carry the code in its query.
   */
  redirectPath: string;
  /**
   * Handed to the controller instead of being embedded in `redirectUrl`, so a
   * session-granting credential stops travelling in a URL.
   */
  exchangeCode?: string;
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
      return this.errorResult("unsupported_provider");
    }

    const defaultRedirectPath = this.getDefaultRedirectPath();

    if (props.error) {
      return this.errorResult("oauth_provider_error", defaultRedirectPath);
    }

    if (!props.state || !props.code) {
      return this.errorResult("invalid_oauth_callback", defaultRedirectPath);
    }

    const oauthStateAction = await rbacActionApi
      .findById({
        id: props.state,
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            "Cache-Control": "no-store",
          },
        },
      })
      .catch(() => undefined);

    if (!oauthStateAction) {
      return this.errorResult("invalid_oauth_state", defaultRedirectPath);
    }

    const payload = (oauthStateAction.payload || {}) as TOAuthStatePayload;
    const oauthPayload = payload.oauth;
    // A row written before redirect validation existed can still carry an
    // off-origin target, so the stored value is normalised on the way out too.
    const redirectPath = this.normalizeRedirectPath(oauthPayload?.redirectTo);

    if (payload.type !== "oauth-state") {
      return this.errorResult("invalid_oauth_state_type", redirectPath);
    }

    if (oauthPayload?.provider !== props.provider) {
      return this.errorResult("invalid_oauth_state_provider", redirectPath);
    }

    if (
      !oauthPayload?.flow ||
      !["signin", "link"].includes(oauthPayload.flow)
    ) {
      return this.errorResult("invalid_oauth_state_flow", redirectPath);
    }

    // Kept for one release: a row consumed by the previous implementation only
    // carries the mark in its payload.
    if (oauthPayload?.consumedAt) {
      return this.errorResult("oauth_state_consumed", redirectPath);
    }

    if (!hasLiveActionExpiry(oauthStateAction.expiresAt)) {
      return this.errorResult("oauth_state_expired", redirectPath);
    }

    if (!RBAC_OAUTH_GOOGLE_CLIENT_ID || !RBAC_OAUTH_GOOGLE_CLIENT_SECRET) {
      return this.errorResult("oauth_profile_failed", redirectPath);
    }

    const consumedState = await consumeOauthAction({
      id: oauthStateAction.id,
      payload,
      secretKey: RBAC_SECRET_KEY,
    });

    // The state is claimed by the write, so a second callback carrying the
    // same state loses the race here instead of completing a second sign-in.
    if (!consumedState) {
      return this.errorResult("oauth_state_consumed", redirectPath);
    }

    const profile = await this.getGoogleProfile({ code: props.code }).catch(
      () => undefined,
    );

    if (!profile) {
      return this.errorResult("oauth_profile_failed", redirectPath);
    }

    const flow = oauthPayload.flow;
    const sourceSubjectId = oauthPayload.sourceSubjectId || undefined;

    if (flow === "link" && !sourceSubjectId) {
      return this.errorResult("oauth_link_requires_subject", redirectPath);
    }

    if (!this.owner) {
      throw new Error(
        "Configuration error. Google sign-in requires the Subject service",
      );
    }
    const accounts = new GoogleAccount(this.owner);
    let target: Awaited<ReturnType<GoogleAccount["resolve"]>>;
    try {
      target = await accounts.resolve(profile, {
        flow,
        sourceSubjectId,
        linkProof: oauthPayload.linkProof,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith("Conflict error.")
      ) {
        return this.errorResult("oauth_existing_account", redirectPath);
      }
      throw error;
    }
    if ("error" in target) {
      return this.errorResult(target.error, redirectPath);
    }
    const targetSubjectId = target.subjectId;
    if (flow === "link") {
      // Linking changes the owner's methods. It must not issue a session to the callback browser.
      return {
        redirectPath,
        redirectUrl: this.buildHostRedirectUrl({
          path: redirectPath,
          params: { oauthLinked: props.provider },
        }),
      };
    }

    const exchangeAction = await rbacActionApi.create({
      data: {
        expiresAt: new Date(
          Date.now() + RBAC_OAUTH_EXCHANGE_LIFETIME_IN_SECONDS * 1000,
        ),
        payload: {
          type: "oauth-exchange",
          oauth: {
            provider: props.provider,
            subjectId: targetSubjectId,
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

    await rbacSubjectsToActionsApi.create({
      data: {
        subjectId: targetSubjectId,
        actionId: exchangeAction.id,
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        },
      },
    });

    return {
      redirectUrl: this.buildHostRedirectUrl({
        path: redirectPath,
        params: {
          // A marker, not a credential: it tells the landing page that a code
          // is waiting in the cookie, without naming the code.
          oauthExchange: props.provider,
          ...(RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY
            ? { code: exchangeAction.id }
            : {}),
        },
      }),
      redirectPath,
      exchangeCode: exchangeAction.id,
    };
  }

  protected async getGoogleProfile(props: {
    code: string;
  }): Promise<IGoogleProfile> {
    if (!RBAC_OAUTH_GOOGLE_CLIENT_ID || !RBAC_OAUTH_GOOGLE_CLIENT_SECRET) {
      throw new Error(
        "Configuration error. Google OAuth credentials are not configured",
      );
    }

    const redirectUri =
      RBAC_OAUTH_GOOGLE_REDIRECT_URI ||
      `${API_SERVICE_URL}/api/rbac/subjects/authentication/oauth/google/callback`;

    const tokenBody = new URLSearchParams({
      code: props.code,
      client_id: RBAC_OAUTH_GOOGLE_CLIENT_ID,
      client_secret: RBAC_OAUTH_GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: tokenBody,
    });

    if (!tokenResponse.ok) {
      throw new Error("Authentication error. Failed to exchange oauth code");
    }

    const tokenJson = (await tokenResponse.json()) as {
      access_token?: string;
    };

    if (!tokenJson.access_token) {
      throw new Error("Authentication error. OAuth token is missing");
    }

    const profileResponse = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
        },
      },
    );

    if (!profileResponse.ok) {
      throw new Error("Authentication error. Failed to get oauth profile");
    }

    const profileJson = (await profileResponse.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      hd?: string;
      name?: string;
    };

    if (typeof profileJson.sub !== "string" || !profileJson.sub.trim()) {
      throw new Error("Authentication error. OAuth profile account id missing");
    }

    const email = profileJson.email?.trim().toLowerCase() || undefined;
    const hosted =
      email?.endsWith("@gmail.com") ||
      (typeof profileJson.hd === "string" && !!profileJson.hd.trim());
    return {
      providerAccountId: profileJson.sub,
      email,
      emailVerified: !!email && profileJson.email_verified === true && hosted,
      name: profileJson.name,
    };
  }

  protected errorResult(code: string, path?: string): IResult {
    const redirectPath = this.normalizeRedirectPath(path);

    return {
      redirectUrl: this.buildHostRedirectUrl({
        path: redirectPath,
        params: {
          oauthError: code,
        },
      }),
      redirectPath,
    };
  }

  protected buildHostRedirectUrl(props: {
    path: string;
    params?: Record<string, string>;
  }) {
    const path = this.normalizeRedirectPath(props.path);
    const url = new URL(path, NEXT_PUBLIC_HOST_SERVICE_URL);

    Object.entries(props.params || {}).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    return url.toString();
  }

  protected normalizeRedirectPath(path?: unknown) {
    return resolveRedirectTarget({
      target: path,
      allowedOrigins: this.getAllowedRedirectOrigins(),
    });
  }

  protected getDefaultRedirectPath() {
    return resolveDefaultRedirectPath({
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
}
