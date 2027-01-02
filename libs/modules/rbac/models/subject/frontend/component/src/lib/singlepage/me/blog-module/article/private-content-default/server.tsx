"use server";

import "server-only";
import type { ReactNode } from "react";
import {
  REACT_QUERY_MAX_CONCURRENT_QUERIES,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";

import { api as blogModuleArticlesToWebsiteBuilderModuleWidgetsApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/server";
import { Component as BlogModulePlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component";
import { api as websiteBuilderModuleWidgetApi } from "@sps/website-builder/models/widget/sdk/server";
import { Component as WebsiteBuilderModuleWidget } from "@sps/website-builder/models/widget/frontend/component";
import Client from "./client";
import type { IComponentProps } from "./interface";

const options = { credentials: "omit" } as const;

async function section(id: string, articleId: string, language: string) {
  if (!UUID_VALUE_REGEX.test(id)) throw new Error("Invalid placement ID");
  const link =
    await blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.findById({
      id,
      options,
    });
  if (
    link?.id !== id ||
    link.articleId !== articleId ||
    link.variant === "hidden"
  )
    return null;
  if (link.variant !== "default") return undefined;
  if (!UUID_VALUE_REGEX.test(link.websiteBuilderModuleWidgetId)) return null;
  const widget = await websiteBuilderModuleWidgetApi.findById({
    id: link.websiteBuilderModuleWidgetId,
    options,
  });
  if (
    !widget ||
    widget.id !== link.websiteBuilderModuleWidgetId ||
    widget.variant === "hidden"
  )
    return null;
  // This renderer needs the ordered material graph and file slots from the scoped reader.
  if (widget.variant === "content-protected-rich") return undefined;
  return (
    <BlogModulePlacement
      key={id}
      isServer
      language={language}
      variant="default"
      dataSource="props"
      data={link}
    >
      <WebsiteBuilderModuleWidget
        isServer
        language={language}
        variant={widget.variant as any}
        {...(widget.variant === "content-rich" && {
          typography: "article" as const,
        })}
        dataSource="props"
        data={widget}
      />
    </BlogModulePlacement>
  );
}

/** Only a guest-readable prefix enters cached HTML. Retry the rest in order with the current Subject. */
export default async function Server(props: IComponentProps) {
  if (props.orderIndex !== undefined || props.inlineIndices?.length) {
    return <Client {...props} isServer={false} />;
  }
  const { id: articleId, variant } = props.blogModuleArticle;
  const renderedIds: string[] = [];
  const sections: ReactNode[] = [];
  let needsClient =
    variant === "publication-with-private-content" ||
    variant === "overview-with-private-content-default";
  try {
    const keys = await blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.find({
      options,
      metadataOnly: true,
      params: {
        filters: {
          and: [{ column: "articleId", method: "eq", value: articleId }],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    if (!keys) needsClient = true;
    const limit = Math.max(1, REACT_QUERY_MAX_CONCURRENT_QUERIES);
    for (let i = 0; keys && i < keys.length; i += limit) {
      const batch = keys.slice(i, i + limit);
      const results = await Promise.allSettled(
        batch.map(({ id }) => section(id, articleId, props.language)),
      );
      for (const [index, result] of results.entries()) {
        if (result.status === "rejected" || result.value === undefined) {
          needsClient = true;
          break;
        }
        renderedIds.push(batch[index].id);
        sections.push(result.value);
      }
      if (renderedIds.length < i + batch.length) break;
    }
  } catch {
    // A server failure alone never establishes a subscription requirement.
    needsClient = true;
  }
  return (
    <>
      {sections}
      {needsClient && (
        <Client
          isServer={false}
          variant={props.variant}
          blogModuleArticle={props.blogModuleArticle}
          language={props.language}
          renderedIds={renderedIds}
        />
      )}
    </>
  );
}
