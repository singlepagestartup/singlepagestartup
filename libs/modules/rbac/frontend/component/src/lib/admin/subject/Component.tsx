"use client";

import { SubjectWallets } from "@sps/rbac/relations/subjects-to-billing-module-wallets/frontend/component";
import { SubjectExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { SubjectFiles } from "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component";
import { Component as ParentComponent } from "@sps/rbac/models/subject/frontend/component";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { Component as SubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { Component as SubjectsToEcommerceModuleOrders } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/frontend/component";
import { Component as SubjectsToNotificationModuleTopics } from "@sps/rbac/relations/subjects-to-notification-module-topics/frontend/component";
import { Component as SubjectsToBillingModulePaymentIntents } from "@sps/rbac/relations/subjects-to-billing-module-payment-intents/frontend/component";
import { Component as SubjectsToSocialModuleProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/frontend/component";
import { Component as SubjectsToEcommerceModuleProducts } from "@sps/rbac/relations/subjects-to-ecommerce-module-products/frontend/component";
import { Component as SubjectsToBlogModuleArticles } from "@sps/rbac/relations/subjects-to-blog-module-articles/frontend/component";
import { Component as SubjectsToActions } from "@sps/rbac/relations/subjects-to-actions/frontend/component";
import { Component as SubjectsToBillingModuleCurrencies } from "@sps/rbac/relations/subjects-to-billing-module-currencies/frontend/component";

import { Component as SubjectsToEcommerceModuleStores } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/frontend/component";

export function Component({ language }: { language: string }) {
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
            subjectsToBillingModuleWallets={
              props.data?.id ? (
                <SubjectWallets
                  language={props.language}
                  subjectId={props.data.id}
                />
              ) : undefined
            }
            subjectsToExecutions={
              props.data?.id ? (
                <SubjectExecutions
                  key={props.data.id}
                  subjectId={props.data.id}
                  language={props.language}
                />
              ) : undefined
            }
            subjectsToFileStorageModuleFiles={
              props.data?.id ? (
                <SubjectFiles
                  language={props.language}
                  subjectId={props.data.id}
                />
              ) : undefined
            }
            subjectsToEcommerceModuleStores={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToEcommerceModuleStores
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToEcommerceModuleProducts={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToEcommerceModuleProducts
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToSocialModuleProfiles={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToSocialModuleProfiles
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToIdentities={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToIdentities
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToEcommerceModuleOrders={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToEcommerceModuleOrders
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToBillingModulePaymentIntents={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToBillingModulePaymentIntents
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToNotificationModuleTopics={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToNotificationModuleTopics
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToRoles={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToRoles
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToBlogModuleArticles={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToBlogModuleArticles
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToActions={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToActions
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
            subjectsToBillingModuleCurrencies={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <SubjectsToBillingModuleCurrencies
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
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
      }}
    />
  );
}
