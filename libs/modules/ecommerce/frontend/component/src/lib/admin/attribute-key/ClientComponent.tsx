"use client";

import type { IComponentProps } from "./interface";
import { Component as ParentComponent } from "@sps/ecommerce/models/attribute-key/frontend/component";
import { Component as AttributeKeysToAttributes } from "@sps/ecommerce/relations/attribute-keys-to-attributes/frontend/component";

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
            attributeKeysToAttributes={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <AttributeKeysToAttributes
                  language={props.language}
                  isServer={false}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "attributeKeyId",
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
