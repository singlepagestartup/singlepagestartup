"use client";

import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/widgets-to-website-builder-module-widgets/frontend/component";

import { Component as Article } from "@sps/blog/models/article/frontend/component";
import { Component as Category } from "@sps/blog/models/category/frontend/component";
import { Component as Widget } from "@sps/blog/models/widget/frontend/component";
import { Component as WidgetsToArticles } from "@sps/blog/relations/widgets-to-articles/frontend/component";
import { Component as WidgetsToCategories } from "@sps/blog/relations/widgets-to-categories/frontend/component";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <Widget
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      widgetsToWebsiteBuilderModuleWidgets={({ data }) =>
        data ? (
          <WidgetsToWebsiteBuilderModuleWidgets
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            apiProps={{
              params: {
                filters: {
                  and: [{ column: "widgetId", method: "eq", value: data.id }],
                },
              },
            }}
          />
        ) : null
      }
      widgetsToArticles={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <WidgetsToArticles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Widget"
            rightModelAdminFormLabel="Article"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Widget
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.widgetId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Article
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.articleId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
      widgetsToCategories={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <WidgetsToCategories
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Widget"
            rightModelAdminFormLabel="Category"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Widget
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.widgetId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Category
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.categoryId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
}
