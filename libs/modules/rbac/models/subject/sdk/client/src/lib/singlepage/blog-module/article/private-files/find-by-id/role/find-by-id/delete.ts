"use client";
import { useMutation } from "@tanstack/react-query";
import { route } from "@sps/rbac/models/subject/sdk/model";
import { saveArticleFile } from "../../../utils";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
export type IResult =
  IServerResult["IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteResult"];
type IVariables =
  IServerProps["IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteProps"];

export type IProps = IVariables;
export function action() {
  return useMutation({
    mutationKey: [
      route +
        "/blog-module/articles/:articleId/private-files/:fileId/roles/:roleId",
      "DELETE",
    ],
    mutationFn: (variables: IProps) =>
      saveArticleFile(
        variables,
        api.blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete,
      ),
    retry: false,
    gcTime: 0,
  });
}
