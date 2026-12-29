"use client";
import { useMutation } from "@tanstack/react-query";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { saveArticleFile } from "./utils";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
export type IResult =
  IServerResult["IBlogModuleArticleFindByIdPrivateFileCreateResult"];
type IVariables =
  IServerProps["IBlogModuleArticleFindByIdPrivateFileCreateProps"];

export type IProps = IVariables;
export function action() {
  return useMutation({
    mutationKey: [
      route + "/blog-module/articles/:articleId/private-files",
      "POST",
    ],
    mutationFn: (variables: IProps) =>
      saveArticleFile(
        variables,
        api.blogModuleArticleFindByIdPrivateFileCreate,
      ),
    retry: false,
    gcTime: 0,
  });
}
