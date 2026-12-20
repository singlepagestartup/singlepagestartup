import { Component as CrmModuleWidgetsToForms } from "@sps/crm/relations/widgets-to-forms/frontend/component";
import { Component as CrmModuleWidgetsToWebsiteBuilderModuleWidgets } from "@sps/crm/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { Component as CrmModuleForm } from "@sps/crm/models/form/frontend/component";
import { Component as RbacModuleSubject } from "@sps/rbac/models/subject/frontend/component";
import { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return (
    <CrmModuleWidgetsToWebsiteBuilderModuleWidgets
      language={props.language}
      isServer={props.isServer}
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
      {({ data: crmModuleWidgetsToWebsiteBuilderModuleWidgets }) => {
        if (!crmModuleWidgetsToWebsiteBuilderModuleWidgets?.length) {
          return <Forms {...props} />;
        }
        return crmModuleWidgetsToWebsiteBuilderModuleWidgets.map((relation) =>
          relation.variant === "hidden" ? null : (
            <CrmModuleWidgetsToWebsiteBuilderModuleWidgets
              key={relation.id}
              isServer={props.isServer}
              language={props.language}
              variant="default"
              dataSource="props"
              data={relation}
              className="contents"
            >
              <Forms {...props} />
            </CrmModuleWidgetsToWebsiteBuilderModuleWidgets>
          ),
        );
      }}
    </CrmModuleWidgetsToWebsiteBuilderModuleWidgets>
  );
}

function Forms(props: IComponentProps) {
  return (
    <CrmModuleWidgetsToForms
      language={props.language}
      isServer={props.isServer}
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
      {({ data: crmModuleWidgetsToForms }) => {
        return crmModuleWidgetsToForms?.map((relation) => {
          if (relation.variant === "hidden") return null;
          return (
            <CrmModuleWidgetsToForms
              key={relation.id}
              language={props.language}
              variant="default"
              isServer={props.isServer}
              data={relation}
              dataSource="props"
              className="contents"
            >
              <CrmModuleForm
                language={props.language}
                isServer={props.isServer}
                variant="find"
                apiProps={{
                  params: {
                    filters: {
                      and: [
                        {
                          column: "id",
                          method: "eq",
                          value: relation.formId,
                        },
                      ],
                    },
                  },
                }}
              >
                {({ data }) => {
                  return data?.map((entity) => {
                    return (
                      <CrmModuleForm
                        key={entity.id}
                        isServer={props.isServer}
                        variant={entity.variant as any}
                        dataSource="props"
                        data={entity}
                        language={props.language}
                      >
                        <RbacModuleSubject
                          isServer={props.isServer}
                          crmModuleForm={entity}
                          language={props.language}
                          variant="me-crm-module-form-request-create"
                        />
                      </CrmModuleForm>
                    );
                  });
                }}
              </CrmModuleForm>
            </CrmModuleWidgetsToForms>
          );
        });
      }}
    </CrmModuleWidgetsToForms>
  );
}
