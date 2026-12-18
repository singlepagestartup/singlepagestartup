import {
  IRouteRule,
  MUTATION_SKIPPED_CONTEXT_KEY,
  PRIVATE_RESPONSE_CONTEXT_KEY,
  READ_ONLY_OPERATION_CONTEXT_KEY,
  NEXT_PUBLIC_API_SERVICE_URL,
  prepareFormDataToSend,
  RBAC_SECRET_KEY,
  RouteMatcher,
} from "@sps/shared-utils";
import { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import { api as channelApi } from "@sps/broadcast/models/channel/sdk/server";
import { api as messagesApi } from "@sps/broadcast/models/message/sdk/server";
import { IModel as IBroadcastMessage } from "@sps/broadcast/models/message/sdk/model";
import {
  fetchOutboundUrl,
  logger,
  validObserverPost,
} from "@sps/backend-utils";
import { createSkippedRoutesMatcher } from "./routes";

export type IMiddlewareGeneric = unknown;

/**
 * Project extension seam: framework consumers register routes the observer
 * pipeline must skip via constructor options, merged with the framework
 * defaults (`routes/singlepage.ts`) and the project layer (`routes/startup.ts`).
 */
export interface IMiddlewareOptions {
  skippedRoutes?: IRouteRule[];
}

export interface IPayload {
  trigger: {
    type: "request";
    method: "POST" | "GET" | "PATCH" | "DELETE";
    url: string;
  };
  pipe: {
    method: "POST" | "GET" | "PATCH" | "DELETE";
    url: string;
    headers?: any;
    body?: any;
    postSignature?: string;
  }[];
}

export class Middleware {
  private skippedRoutesMatcher: RouteMatcher;

  constructor(options?: IMiddlewareOptions) {
    this.skippedRoutesMatcher = createSkippedRoutesMatcher(
      options?.skippedRoutes,
    );
  }

  init(): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      const path = c.req.path;
      const method = c.req.method;

      await next();

      if (
        c.get(PRIVATE_RESPONSE_CONTEXT_KEY) ||
        c.get(MUTATION_SKIPPED_CONTEXT_KEY) ||
        c.get(READ_ONLY_OPERATION_CONTEXT_KEY) ||
        this.skippedRoutesMatcher.matches(path, method)
      ) {
        return;
      }

      if (
        c.res.status >= 200 &&
        c.res.status < 300 &&
        ["POST", "PATCH", "DELETE"].includes(method)
      ) {
        try {
          if (!RBAC_SECRET_KEY) {
            throw Error(
              "RBAC_SECRET_KEY is not defined, broadcast middleware 'revalidation' can't request to service.",
            );
          }

          const observerChannels = await channelApi.find({
            metadataOnly: true,
            options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
            params: {
              filters: {
                and: [
                  {
                    column: "title",
                    method: "eq",
                    value: "observer",
                  },
                ],
              },
            },
          });

          if (!observerChannels?.length) {
            return;
          }

          // Notification reads need current data rather than reusable responses.
          const messagesByChannels = await Promise.all(
            observerChannels.map((channel) => {
              if (!RBAC_SECRET_KEY) {
                throw Error(
                  "RBAC_SECRET_KEY is not defined, broadcast middleware 'revalidation' can't request to service.",
                );
              }

              return channelApi
                .messageFind({
                  id: channel.id,
                  params: {
                    filters: {
                      and: [
                        {
                          column: "payload",
                          method: "ilike",
                          value: `%${path}%`,
                        },
                        {
                          column: "payload",
                          method: "ilike",
                          value: `%${method}%`,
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
                })
                .then((result) => result || [])
                .catch((error) => {
                  logger.error(error);
                  return [];
                });
            }),
          );

          const messages = Array.from(
            new Map(
              messagesByChannels
                .flat()
                .filter((message) => !!message?.id)
                .map((message) => [message.id, message]),
            ).values(),
          );

          if (messages?.length) {
            for (const message of messages) {
              try {
                const payload: IPayload = JSON.parse(message.payload);

                if (
                  payload.trigger.method === method &&
                  payload.trigger.url ===
                    `${NEXT_PUBLIC_API_SERVICE_URL}${path}`
                ) {
                  const responseClone = c.res.clone();
                  const text = await responseClone.text();

                  let triggerResult: any = null;

                  if (text) {
                    try {
                      triggerResult = JSON.parse(text);
                    } catch {
                      triggerResult = text; // не JSON
                    }
                  }

                  this.executePipeline({
                    message,
                    pipe: payload.pipe,
                    index: 0,
                    triggerResult,
                  }).catch((error) => {
                    logger.error(error);
                  });
                }
              } catch (error) {
                logger.error(error);
              }
            }
          }
        } catch (error) {
          logger.error(error);
        }
      }
    });
  }

  async executePipeline(props: {
    message: IBroadcastMessage;
    pipe: IPayload["pipe"];
    index: number;
    triggerResult: any;
    previouseResult?: any;
  }) {
    try {
      const { pipe, index, triggerResult, message, previouseResult } = props;

      const options: any = {
        method: props.pipe[index].method,
        headers: {
          ...props.pipe[index].headers,
        },
      };

      const step = pipe[index];
      if (step.postSignature !== undefined) {
        if (
          !RBAC_SECRET_KEY ||
          step.method !== "POST" ||
          step.body !== undefined ||
          step.headers !== undefined ||
          typeof step.postSignature !== "string" ||
          typeof step.url !== "string" ||
          !step.url.startsWith(`${NEXT_PUBLIC_API_SERVICE_URL}/api/`) ||
          !validObserverPost(step.url, step.postSignature)
        ) {
          throw new Error("Invalid internal observer request");
        }
        options.headers = { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY };
      }

      if (pipe[index].body) {
        const replaceTemplateWithData = (key: string, data: any, body: any) => {
          const bodyString = JSON.stringify(body);

          const bodyHasTriggerResult = JSON.stringify(
            pipe[index].body,
          ).includes(`[${key}.`);

          if (!bodyHasTriggerResult) {
            return body;
          }

          return JSON.parse(
            bodyString.replace(
              new RegExp(`\\[${key}\\.[a-zA-Z0-9.]+\\]`, "g"),
              (match) => {
                const path = match.slice(key.length + 2, -1);
                const value = path.split(".").reduce((acc, key) => {
                  return acc[key];
                }, data);

                return value;
              },
            ),
          );
        };

        const body = replaceTemplateWithData(
          "previouseResult",
          previouseResult,
          replaceTemplateWithData(
            "triggerResult",
            triggerResult,
            pipe[index].body,
          ),
        );

        const formData = prepareFormDataToSend(body);

        options.body = formData;
      }

      const response = await fetchOutboundUrl(pipe[index].url, options, {
        allowServiceOrigins: true,
      });
      if (!response.ok) return;
      if (pipe.length > index + 1) {
        const result = await response.json();
        return this.executePipeline({
          message,
          pipe,
          index: index + 1,
          triggerResult,
          previouseResult: result,
        });
      }
      if (!RBAC_SECRET_KEY)
        throw new Error("Missing observer service credential");
      await messagesApi.delete({
        id: message.id,
        options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
      });
    } catch (error) {
      logger.error(error);
    }
  }
}
