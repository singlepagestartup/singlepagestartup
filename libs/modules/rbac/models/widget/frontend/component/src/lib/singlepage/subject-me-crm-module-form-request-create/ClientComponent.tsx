"use client";
import type { IComponentPropsExtended } from "./interface";
import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { Component as WidgetsToCrmModuleWidgets } from "@sps/rbac/relations/widgets-to-crm-module-widgets/frontend/component";
import { Component as CrmModuleWidgetsToForms } from "@sps/crm/relations/widgets-to-forms/frontend/component";
import { Component as CrmModuleForm } from "@sps/crm/models/form/frontend/component";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
export function Component(props: IComponentPropsExtended) {
  const unavailable = (
    <p role="alert">
      {props.language === "ru"
        ? "Форма временно недоступна."
        : "The form is currently unavailable."}
    </p>
  );
  return (
    <WidgetsToWebsiteBuilderModuleWidgets
      language={props.language}
      isServer={false}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: props.data.id }],
          },
        },
      }}
    >
      {({ data: frames }) =>
        frames?.length === 1 ? (
          <WidgetsToWebsiteBuilderModuleWidgets
            isServer={false}
            variant="default"
            dataSource="props"
            data={frames[0]}
            language={props.language}
          >
            <WidgetsToCrmModuleWidgets
              language={props.language}
              isServer={false}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "widgetId",
                        method: "eq",
                        value: props.data.id,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data: links }) =>
                links?.length === 1 ? (
                  <div
                    data-module="rbac"
                    data-relation="widgets-to-crm-module-widgets"
                    data-id={links[0].id}
                    data-variant={links[0].variant}
                    className="contents"
                  >
                    <CrmModuleWidgetsToForms
                      language={props.language}
                      isServer={false}
                      variant="find"
                      apiProps={{
                        params: {
                          filters: {
                            and: [
                              {
                                column: "widgetId",
                                method: "eq",
                                value: links[0].crmModuleWidgetId,
                              },
                            ],
                          },
                          orderBy: {
                            and: [{ column: "orderIndex", method: "asc" }],
                          },
                        },
                      }}
                    >
                      {({ data: forms }) =>
                        forms?.length
                          ? forms.map((link) => (
                              <CrmModuleForm
                                key={link.id}
                                language={props.language}
                                isServer={false}
                                variant="find"
                                apiProps={{
                                  params: {
                                    filters: {
                                      and: [
                                        {
                                          column: "id",
                                          method: "eq",
                                          value: link.formId,
                                        },
                                      ],
                                    },
                                  },
                                }}
                              >
                                {({ data }) =>
                                  data?.length === 1 ? (
                                    <div
                                      data-module="crm"
                                      data-relation="widgets-to-forms"
                                      data-id={link.id}
                                      data-variant={link.variant}
                                      className="contents"
                                    >
                                      <Subject
                                        isServer={false}
                                        variant="me-crm-module-form-request-create"
                                        crmModuleForm={data[0]}
                                        language={props.language || "en"}
                                      />
                                    </div>
                                  ) : (
                                    unavailable
                                  )
                                }
                              </CrmModuleForm>
                            ))
                          : unavailable
                      }
                    </CrmModuleWidgetsToForms>
                  </div>
                ) : (
                  unavailable
                )
              }
            </WidgetsToCrmModuleWidgets>
          </WidgetsToWebsiteBuilderModuleWidgets>
        ) : (
          unavailable
        )
      }
    </WidgetsToWebsiteBuilderModuleWidgets>
  );
}
