"use client";

import { useCallback } from "react";
import { IComponentProps as IRelationTableProps } from "@sps/social/relations/profiles-to-blog-module-articles/frontend/component/src/lib/singlepage/admin-v2/table/interface";
import { Component as ProfilesToBlogModuleArticles } from "@sps/social/relations/profiles-to-blog-module-articles/frontend/component";
import { Component as BlogArticle } from "@sps/blog/models/article/frontend/component";

import { Component as ParentComponent } from "@sps/social/models/profile/frontend/component";
import { Component as ProfilesToActions } from "@sps/social/relations/profiles-to-actions/frontend/component";
import { Component as ProfilesToAttributes } from "@sps/social/relations/profiles-to-attributes/frontend/component";
import { Component as ProfilesToChats } from "@sps/social/relations/profiles-to-chats/frontend/component";
import { Component as ProfilesToEcommerceModuleProducts } from "@sps/social/relations/profiles-to-ecommerce-module-products/frontend/component";
import { Component as ProfilesToFileStorageModuleFiles } from "@sps/social/relations/profiles-to-file-storage-module-files/frontend/component";
import { Component as ProfilesToKnowledgeModuleSources } from "@sps/social/relations/profiles-to-knowledge-module-sources/frontend/component";
import { Component as ProfilesToMessages } from "@sps/social/relations/profiles-to-messages/frontend/component";
import { Component as ProfilesToSkills } from "@sps/social/relations/profiles-to-skills/frontend/component";
import { Component as ProfilesToWebsiteBuilderModuleWidgets } from "@sps/social/relations/profiles-to-website-builder-module-widgets/frontend/component";
import { Component as EcommerceProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as FileStorageFile } from "@sps/file-storage/models/file/frontend/component";
import { Component as KnowledgeSource } from "@sps/knowledge/models/source/frontend/component";
import { Component as WebsiteBuilderWidget } from "@sps/website-builder/models/widget/frontend/component";
import { IComponentProps } from "./interface";
import { Component as Action } from "../../action";
import { Component as Attribute } from "../../attribute";
import { Component as Chat } from "../../chat";
import { Component as Message } from "../../message";
import { Component as Profile } from "../";
import { Component as Skill } from "../../skill";

export function Component(props: IComponentProps) {
  const renderProfileForm = useCallback<
    NonNullable<IRelationTableProps["leftModelAdminForm"]>
  >(
    ({ data }) =>
      data ? (
        <Profile
          language={props.language}
          isServer={false}
          variant="admin-v2-form"
          data={{ id: data.profileId } as any}
        />
      ) : null,
    [],
  );
  const renderBlogArticleForm = useCallback<
    NonNullable<IRelationTableProps["rightModelAdminForm"]>
  >(
    ({ data }) =>
      data ? (
        <BlogArticle
          language={props.language}
          isServer={false}
          variant="admin-v2-form"
          data={{ id: data.blogModuleArticleId } as any}
        />
      ) : null,
    [],
  );
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      profilesToBlogModuleArticles={({ data }) => {
        if (!data) {
          return null;
        }
        return (
          <ProfilesToBlogModuleArticles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            defaultProfileId={data.id}
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Article"
            leftModelAdminForm={renderProfileForm}
            rightModelAdminForm={renderBlogArticleForm}
            apiProps={{
              params: {
                filters: {
                  and: [{ column: "profileId", method: "eq", value: data.id }],
                },
              },
            }}
          />
        );
      }}
      profilesToKnowledgeModuleSources={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToKnowledgeModuleSources
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Source"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <KnowledgeSource
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.knowledgeModuleSourceId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToSkills={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToSkills
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            defaultProfileId={data.id}
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Skill"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Skill
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.skillId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToFileStorageModuleFiles={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToFileStorageModuleFiles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="File"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <FileStorageFile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.fileStorageModuleFileId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToWebsiteBuilderModuleWidgets={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToWebsiteBuilderModuleWidgets
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Widget"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <WebsiteBuilderWidget
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.websiteBuilderModuleWidgetId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToAttributes={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToAttributes
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Attribute"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Attribute
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.attributeId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToChats={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToChats
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Chat"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Chat
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.chatId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToMessages={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToMessages
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Message"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Message
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.messageId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToEcommerceModuleProducts={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToEcommerceModuleProducts
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Product"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <EcommerceProduct
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.ecommerceModuleProductId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
      profilesToActions={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <ProfilesToActions
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Profile"
            rightModelAdminFormLabel="Action"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Profile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.profileId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Action
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.actionId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "profileId",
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
