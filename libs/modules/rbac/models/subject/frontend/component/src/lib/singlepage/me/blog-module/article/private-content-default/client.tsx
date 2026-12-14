"use client";
import "client-only";

import { memo, useCallback } from "react";
import { useQueries } from "@tanstack/react-query";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import { Component as BlogModuleArticlesToWebsiteBuilderModuleWidgets } from "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component";
import { Component as BlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component";
import type { IModel as IBlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  api,
  privateMediaPath,
  queryClient,
} from "@sps/rbac/models/subject/sdk/client";
import type { IComponentProps } from "./interface";
import { Component as ChildComponent } from "./Component";
import { PrivateArticleFile } from "./PrivateArticleFile";

export default function Client(props: IComponentProps) {
  const articleId = props.blogModuleArticle.id;
  const { language } = props;
  const widgets = (
    <ArticleWidgets articleId={articleId} language={language} showLocked />
  );
  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      fallback={widgets}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <BlogModuleArticlesToFileStorageModuleFiles
            key={data.id}
            language={language}
            isServer={false}
            variant="find"
            skeleton={
              <ArticleWidgets
                articleId={articleId}
                language={language}
                showLocked={false}
              />
            }
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "articleId", method: "eq", value: articleId },
                    { column: "variant", method: "eq", value: "private" },
                  ],
                },
                orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
              },
            }}
          >
            {({ data: placements }) => (
              <ArticleFiles
                articleId={articleId}
                language={language}
                subjectId={data.id}
                placements={placements ?? []}
              />
            )}
          </BlogModuleArticlesToFileStorageModuleFiles>
        ) : (
          widgets
        )
      }
    </Subject>
  );
}

interface IArticleFilesProps {
  articleId: string;
  language: string;
  subjectId: string;
  placements: IBlogModuleArticlesToFileStorageModuleFiles[];
}

type TMediaMetadata = Awaited<ReturnType<typeof api.privateMediaMetadata>>;

function ArticleFiles(props: IArticleFilesProps) {
  const results = useQueries(
    {
      queries: props.placements.map(({ fileStorageModuleFileId: fileId }) => ({
        queryKey: [privateMediaPath(["files", fileId]), props.subjectId],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api.privateMediaMetadata({
            target: ["files", fileId],
            signal,
          }),
        gcTime: 0,
        retry: false,
      })),
    },
    queryClient,
  );
  const files = props.placements.flatMap((data, index) => {
    const result = results[index];
    if (!result?.data || result.isError) return [];
    return (
      <AuthorizedFile
        key={data.id}
        data={data}
        metadata={result.data}
        language={props.language}
      />
    );
  });
  const loading = results.some((result) => result.isPending);
  const error = results.some(
    (result) =>
      result.isError && ![401, 403, 404].includes(Number(result.error.cause)),
  );
  return (
    <ChildComponent
      language={props.language}
      loading={loading}
      error={error}
      files={files}
      widgets={
        <ArticleWidgets
          articleId={props.articleId}
          language={props.language}
          showLocked={!files.length && !loading}
        />
      }
    />
  );
}

interface IAuthorizedFileProps {
  data: IBlogModuleArticlesToFileStorageModuleFiles;
  metadata: TMediaMetadata;
  language: string;
}

const AuthorizedFile = memo(function AuthorizedFile(
  props: IAuthorizedFileProps,
) {
  const fileId = props.data.fileStorageModuleFileId;
  const onDownload = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      api.privateMediaDownload({
        target: ["files", fileId],
        signal,
        maxBytes,
      }),
    [fileId],
  );
  return (
    <PrivateArticleFile
      data={props.data}
      metadata={props.metadata}
      streamSrc={privateMediaPath(["files", fileId])}
      language={props.language}
      onDownload={onDownload}
    />
  );
});

interface IArticleWidgetsProps {
  articleId: string;
  language: string;
  showLocked: boolean;
}

function ArticleWidgets(props: IArticleWidgetsProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-is-authorized-wrapper-default"
      apiProps={{
        params: {
          permission: {
            method: "GET",
            route: "/api/blog/articles-to-website-builder-module-widgets",
          },
        },
      }}
      fallback={
        props.showLocked ? (
          <BlogModuleArticle
            isServer={false}
            variant="private-content-default"
            language={props.language}
            access="locked"
            actionHref={`/${props.language}/ecommerce`}
          />
        ) : (
          <></>
        )
      }
    >
      <BlogModuleArticlesToWebsiteBuilderModuleWidgets
        language={props.language}
        isServer={false}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [
                { column: "articleId", method: "eq", value: props.articleId },
              ],
            },
          },
        }}
      >
        {({ data }) =>
          data?.map((entity) => (
            <BlogModuleArticlesToWebsiteBuilderModuleWidgets
              key={entity.id}
              isServer={false}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ))
        }
      </BlogModuleArticlesToWebsiteBuilderModuleWidgets>
    </Subject>
  );
}
