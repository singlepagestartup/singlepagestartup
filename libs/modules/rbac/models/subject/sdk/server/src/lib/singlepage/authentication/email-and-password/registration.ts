import {
  sessionRequest,
  sessionResult,
  type IBrowserSession,
  type IBrowserResult,
} from "../session";
import { serverHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  type NextRequestOptions,
  prepareFormDataToSend,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

interface IRegistrationContext {
  login: string;
  purpose?: "registration" | "add-password";
  roles?: { slug: string }[];
}

interface ITransportProps {
  host?: string;
  onUnauthorized?: () => void;
  params?: Record<string, any>;
  options?: Partial<NextRequestOptions>;
}

export interface IProps extends ITransportProps {
  data: IRegistrationContext & {
    password: string;
    challengeId?: string;
    code?: string;
  };
}

export interface ICodeProps extends ITransportProps {
  data: IRegistrationContext & {
    previousChallengeId?: string;
    language?: string;
  };
}

export interface IResult {
  jwt: string;
  refresh: string;
}

export interface ICodeResult {
  challengeId: string;
  expiresInSeconds: number;
  retryAfterSeconds: number;
}

async function post<TResult>(
  props: (IProps | ICodeProps) & Partial<IBrowserSession>,
  suffix: "" | "/code",
): Promise<TResult> {
  const { params, data, options, host = serverHost } = props;

  const request: NextRequestOptions = {
    credentials: "include",
    ...options,
    method: "POST",
    body: prepareFormDataToSend({ data }),
    redirect: "error",
    cache: "no-store",
    next: { ...options?.next, revalidate: 0, cache: "no-store" },
  };
  const response = await fetch(
    `${host}${route}/authentication/email-and-password/registration${suffix}?${QueryString.stringify(params, { encodeValuesOnly: true })}`,
    sessionRequest(props, request),
  );

  try {
    const json = await responsePipe<{ data: TResult }>({
      res: response,
      onUnauthorized: props.onUnauthorized,
    });
    return transformResponseItem<TResult>(json);
  } catch (error) {
    if (response.status === 429 && error instanceof Error) {
      const retryAfterSeconds = Number(response.headers.get("Retry-After"));
      if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
        Object.assign(error, { retryAfterSeconds });
      }
    }
    throw error;
  }
}

export function action(
  props: IProps & IBrowserSession,
): Promise<IBrowserResult>;
export function action(props: IProps): Promise<IResult>;
export async function action(
  props: IProps & Partial<IBrowserSession>,
): Promise<IBrowserResult> {
  return sessionResult(props, await post<IResult>(props, ""));
}

export function requestCode(props: ICodeProps): Promise<ICodeResult> {
  return post(props, "/code");
}
