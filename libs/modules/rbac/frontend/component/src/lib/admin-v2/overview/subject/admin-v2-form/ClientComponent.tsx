"use client";

import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import { SubjectExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { SubjectFiles } from "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component";
import {
  Component as ParentComponent,
  SubjectProviderKey,
} from "@sps/rbac/models/subject/frontend/component";
import { Component as SubjectsToActions } from "@sps/rbac/relations/subjects-to-actions/frontend/component";
import { Component as SubjectsToBillingModulePaymentIntents } from "@sps/rbac/relations/subjects-to-billing-module-payment-intents/frontend/component";
import { Component as SubjectsToBlogModuleArticles } from "@sps/rbac/relations/subjects-to-blog-module-articles/frontend/component";
import { Component as SubjectsToEcommerceModuleOrders } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/frontend/component";
import { Component as SubjectsToEcommerceModuleProducts } from "@sps/rbac/relations/subjects-to-ecommerce-module-products/frontend/component";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Component as SubjectsToNotificationModuleTopics } from "@sps/rbac/relations/subjects-to-notification-module-topics/frontend/component";
import { Component as SubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { Component as SubjectsToSocialModuleProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/frontend/component";
import { Component as BillingPaymentIntent } from "@sps/billing/models/payment-intent/frontend/component";
import { Component as BlogArticle } from "@sps/blog/models/article/frontend/component";
import { Component as EcommerceOrder } from "@sps/ecommerce/models/order/frontend/component";
import { Component as EcommerceProduct } from "@sps/ecommerce/models/product/frontend/component";
import { LinkedFile } from "./LinkedFile";
import { Component as NotificationTopic } from "@sps/notification/models/topic/frontend/component";
import { Component as SocialProfile } from "@sps/social/models/profile/frontend/component";
import { IComponentProps } from "./interface";
import { Component as Action } from "../../action";
import { Component as Identity } from "../../identity";
import { Component as Role } from "../../role";
import { Component as Subject } from "../";
import { Wallets } from "./Wallets";

const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

export function renderLinkedSubject({
  language,
  data,
}: {
  language: string;
  data?: { subjectId: string };
}) {
  if (!data) {
    return null;
  }
  return (
    <Subject
      language={language}
      isServer={false}
      variant="admin-v2-form"
      data={{ id: data.subjectId }}
    />
  );
}

function renderLinkedExecution({
  language,
  data,
}: {
  language: string;
  data?: { executionId: string };
}) {
  if (!data) {
    return null;
  }
  return (
    <Execution
      language={language}
      isServer={false}
      variant="admin-v2-records"
      executionId={data.executionId}
      subjectAdminForm={renderLinkedSubject}
    />
  );
}

function renderLinkedFile({
  language,
  data,
}: {
  language: string;
  data?: { fileStorageModuleFileId: string };
}) {
  if (!data) {
    return null;
  }
  return <LinkedFile language={language} id={data.fileStorageModuleFileId} />;
}

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      subjectsToBillingModuleWallets={
        props.data?.id ? (
          <Wallets
            language={props.language}
            subjectId={props.data.id}
            leftModelAdminFormLabel="Subject"
            leftModelAdminForm={renderLinkedSubject}
          />
        ) : undefined
      }
      subjectsToExecutions={
        props.data?.id ? (
          <SubjectExecutions
            key={props.data.id}
            subjectId={props.data.id}
            language={props.language}
            leftModelAdminFormLabel="Subject"
            leftModelAdminForm={renderLinkedSubject}
            rightModelAdminFormLabel="Execution"
            rightModelAdminForm={renderLinkedExecution}
          />
        ) : undefined
      }
      subjectsToFileStorageModuleFiles={
        props.data?.id ? (
          <SubjectFiles
            language={props.language}
            subjectId={props.data.id}
            leftModelAdminFormLabel="Subject"
            leftModelAdminForm={renderLinkedSubject}
            rightModelAdminFormLabel="File"
            rightModelAdminForm={renderLinkedFile}
          />
        ) : undefined
      }
      subjectsToIdentities={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <>
            {data.variant === "agent" && (
              <ParentComponent
                language={props.language}
                isServer={false}
                variant="authentication-me-default"
              >
                {({ data: actor, authenticated }) =>
                  authenticated && actor ? (
                    <SubjectProviderKey
                      key={actor.id + ":" + data.id}
                      actorId={actor.id}
                      subjectId={data.id}
                      language={props.language}
                    />
                  ) : null
                }
              </ParentComponent>
            )}
            <SubjectsToIdentities
              subjectId={data.id}
              language={props.language}
              isServer={false}
              variant="admin-v2-table"
              leftModelAdminFormLabel="Subject"
              rightModelAdminFormLabel="Identity"
              leftModelAdminForm={({ data }) => {
                if (!data) {
                  return;
                }

                return (
                  <Subject
                    language={props.language}
                    isServer={false}
                    variant="admin-v2-form"
                    data={{ id: data.subjectId }}
                  />
                );
              }}
              rightModelAdminForm={({ data }) => {
                if (!data) {
                  return;
                }

                return (
                  <Identity
                    language={props.language}
                    isServer={false}
                    variant="admin-v2-form"
                    data={{ id: data.identityId }}
                    providerIdentity={providerVariants.has(data.variant)}
                  />
                );
              }}
              apiProps={{
                params: {
                  filters: {
                    and: [
                      { column: "subjectId", method: "eq", value: data.id },
                    ],
                  },
                },
              }}
            />
          </>
        );
      }}
      subjectsToRoles={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToRoles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Role"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Role
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.roleId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToEcommerceModuleProducts={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToEcommerceModuleProducts
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Product"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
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
                      column: "subjectId",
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
      subjectsToEcommerceModuleOrders={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToEcommerceModuleOrders
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Order"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <EcommerceOrder
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.ecommerceModuleOrderId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToNotificationModuleTopics={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToNotificationModuleTopics
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Topic"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <NotificationTopic
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.notificationModuleTopicId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToBillingModulePaymentIntents={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToBillingModulePaymentIntents
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Payment intent"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <BillingPaymentIntent
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.billingModulePaymentIntentId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToSocialModuleProfiles={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToSocialModuleProfiles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Profile"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <SocialProfile
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.socialModuleProfileId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToBlogModuleArticles={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToBlogModuleArticles
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Article"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <BlogArticle
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.blogModuleArticleId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "subjectId",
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
      subjectsToActions={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToActions
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Action"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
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
                      column: "subjectId",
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
