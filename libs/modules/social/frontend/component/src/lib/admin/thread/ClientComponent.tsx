"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/social/models/thread/frontend/component";
import { Component as ThreadsToMessages } from "@sps/social/relations/threads-to-messages/frontend/component";
import { Component as ThreadsToActions } from "@sps/social/relations/threads-to-actions/frontend/component";
import { Component as ChatsTothreads } from "@sps/social/relations/chats-to-threads/frontend/component";
import { Component as ThreadsToEcommerceModuleProducts } from "@sps/social/relations/threads-to-ecommerce-module-products/frontend/component";

export function Component({ language }: IComponentProps) {
  return (
    <ParentComponent
      language={language}
      isServer={false}
      variant="admin-table"
      adminForm={(props) => {
        return (
          <ParentComponent
            language={props.language}
            isServer={false}
            data={props.data}
            variant="admin-form"
            threadsToMessages={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <ThreadsToMessages
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "threadId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            threadsToActions={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <ThreadsToActions
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "threadId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            chatsToThreads={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <ChatsTothreads
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "threadId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            threadsToEcommerceModuleProducts={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <ThreadsToEcommerceModuleProducts
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "threadId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
          />
        );
      }}
    />
  );
}
