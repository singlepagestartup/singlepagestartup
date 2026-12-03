import { AdditionalRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { Badge } from "@sps/shared-ui-shadcn";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  execution,
  language,
  subjects,
  crmModuleTaskStages,
  billingModuleTransactions,
}: IComponentPropsExtended) {
  const fields = [
    { label: "Execution ID", value: execution.id },
    { label: "Step", value: execution.stepKey },
    { label: "Capability", value: execution.capability },
    { label: "Provider", value: execution.provider },
    { label: "Model", value: execution.model },
    { label: "Provider request ID", value: execution.providerRequestId },
    { label: "Provider cost (USD)", value: execution.result?.usage?.usd },
    {
      label: "Created",
      value: new Date(execution.createdAt).toLocaleString(language),
    },
    {
      label: "Updated",
      value: new Date(execution.updatedAt).toLocaleString(language),
    },
  ];

  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid gap-3 rounded-md border p-4">
        <div>
          <Badge variant="outline" className="capitalize">
            {execution.state}
          </Badge>
        </div>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="break-words text-sm font-medium">
                {value ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <AdditionalRelations
        module="rbac"
        name="execution"
        id={execution.id}
        language={language}
        sections={[
          {
            id: "subjects-to-executions",
            title: "Subjects",
            content: subjects,
          },
        ]}
        standaloneSections={[
          {
            id: "executions-to-crm-module-tasks-to-stages",
            title: "Task stages",
            content: crmModuleTaskStages,
          },
          {
            id: "executions-to-billing-module-transactions",
            title: "Transactions",
            content: billingModuleTransactions,
          },
        ]}
      />
    </div>
  );
}
