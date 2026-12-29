import { Component as Form } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { RecordFields } from "@sps/shared-frontend-components/singlepage/admin-v2/form/RecordFields";
import {
  canUpdateDecisionInput,
  type IModel,
} from "@sps/rbac/models/execution/sdk/model";
import { Textarea } from "@sps/shared-ui-shadcn";
import type { UseFormReturn } from "react-hook-form";
import type { IComponentPropsExtended } from "./interface";

const labels = {
  decisionInput: "Decision input",
  result: "Result",
  state: "State",
  stepKey: "Step",
  capability: "Capability",
  model: "Model",
  provider: "Provider",
  providerRequestId: "Provider request ID",
  requestDigest: "Request digest",
  terms: "Terms",
  maximum: "Maximum",
  budget: "Budget",
  currencyId: "Currency ID",
  providerMode: "Provider mode",
  providerConnectionId: "Provider connection ID",
  providerIdentityId: "Provider identity ID",
  credentialVersion: "Credential version",
  externalAccount: "External account",
  publicationId: "Publication ID",
  assignmentRevision: "Assignment revision",
  sourceVersions: "Source versions",
  createdAt: "Created",
  updatedAt: "Updated",
} satisfies Record<Exclude<keyof IModel, "id" | "deletedAt">, string>;

export function Component({
  execution,
  language,
  subjects,
  crmModuleTaskStages,
  billingModuleTransactions,
  form,
  onSubmit,
  status,
  error,
}: IComponentPropsExtended & {
  form: UseFormReturn<{ decisionInput: string }>;
  onSubmit: (data: { decisionInput: string }) => void;
  status: "idle" | "pending" | "error" | "success";
  error?: string;
}) {
  const { decisionInput, ...fields } = execution;
  const editable = canUpdateDecisionInput(execution);
  return (
    <Form
      module="rbac"
      name="execution"
      type="model"
      id={execution.id}
      language={language}
      variant="admin-v2-form"
      isServer={false}
      form={editable ? form : undefined}
      onSubmit={onSubmit}
      status={status}
      relationSections={[
        { id: "subjects-to-executions", title: "Subjects", content: subjects },
      ]}
      standaloneRelationSections={[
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
    >
      <div className="grid gap-5">
        <label className="grid gap-2 text-sm font-medium">
          Decision input
          <Textarea
            readOnly={!editable}
            rows={8}
            spellCheck={false}
            className="min-h-28 font-mono text-xs"
            {...form.register("decisionInput")}
          />
        </label>
        <p className="text-sm text-muted-foreground">
          {editable
            ? "Saving edits the stored copy of the request. The digest identifies the original provider request."
            : "Only the decision input of a finished stage check can be edited."}
        </p>
        {form.formState.errors.decisionInput && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.decisionInput.message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <RecordFields record={fields} language={language} labels={labels} />
      </div>
    </Form>
  );
}
