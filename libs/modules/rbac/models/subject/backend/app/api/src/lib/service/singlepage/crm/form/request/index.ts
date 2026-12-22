import { FormNotifications } from "../../../../startup/crm/form/notifications";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { createHash } from "node:crypto";
import {
  requestSubmissionSchema as crmRequestSubmissionSchema,
  type IRequestSubmission as ICrmRequestSubmission,
  type IRequestInput as ICrmRequestInput,
} from "@sps/crm/models/request/sdk/model";
import type { Service as SubjectService } from "../../../index";
import { logger } from "@sps/backend-utils";

export interface IExecuteProps {
  subjectId: string;
  crmModuleFormId: string;
  data: ICrmRequestSubmission;
}
export class Service {
  constructor(readonly service: SubjectService) {}
  async execute(props: IExecuteProps) {
    const entity = await this.service.findById({ id: props.subjectId });
    if (!entity) throw new Error("Not Found error. Subject not found");
    const parsed = crmRequestSubmissionSchema.safeParse(props.data);
    if (!parsed.success)
      throw new Error("Validation error. Invalid CRM submission values");
    const submission = parsed.data;
    const key = createHash("sha256")
      .update(
        `${props.subjectId}:${props.crmModuleFormId}:${submission.submissionId}`,
      )
      .digest("hex");
    const digest = createHash("sha256")
      .update(JSON.stringify(submission))
      .digest("hex");
    const previous = await this.service.modules.crm.request.findSubmission({
      key,
      digest,
    });
    const schedule = () =>
      this.service.modules.crm.request.scheduleSubmissionNotifications(
        { key, digest },
        (request, progress) => {
          const form: unknown = request.payload?.form;
          if (!form || typeof form !== "object" || Array.isArray(form)) {
            throw new Error("Invalid saved CRM submission");
          }
          return new FormNotifications(this.service).enqueue(
            {
              requestId: request.id,
              storeId: request.payload?.storeId,
              form: { ...form },
              author: entity,
            },
            progress,
          );
        },
      );
    if (previous) {
      if (!previous.payload?.notificationRetry) {
        return this.result(entity, previous, true);
      }
      try {
        return this.result(entity, await schedule(), true);
      } catch {
        logger.warn({
          event: "crm.request.retry-failed",
          requestId: previous.id,
        });
        return this.result(entity, previous, true);
      }
    }
    const form = await this.service.modules.crm.form.findById({
      id: props.crmModuleFormId,
    });
    if (!form) throw new Error("Not Found error. CRM Form not found");
    const normalized = await this.normalize(form, submission);
    const intake =
      await this.service.modules.ecommerce.storesToCrmModuleFunnels.resolveFormIntake(
        form.id,
      );
    let scheduled: Awaited<ReturnType<typeof schedule>> | undefined;
    const saved = await this.service.modules.crm.form.submit(
      {
        key,
        digest,
        formId: form.id,
        payload: {
          subjectId: entity.id,
          formId: form.id,
          submissionId: submission.submissionId,
          form: normalized,
          storeId: intake?.storeId,
          notificationRetry: { completed: [] },
        },
      },
      async (requestId) => {
        if (intake) {
          await this.service.customerWork.openFromForm({
            customerId: entity.id,
            storeId: intake.storeId,
            funnelId: intake.funnel.id,
            formId: form.id,
            requestId,
            title: form.title?.ru ?? form.title?.en ?? form.adminTitle,
          });
        }
        try {
          scheduled = await schedule();
        } catch {
          // A failed savepoint rolls back both the jobs and their progress.
          logger.warn({ event: "crm.request.schedule-failed", requestId });
        }
      },
    );
    return this.result(entity, scheduled ?? saved.request, !saved.created);
  }
  private result(entity: any, request: any, replayed: boolean) {
    const status = request.payload?.notificationStatus;
    return {
      ...entity,
      submissionResult: {
        saved: true as const,
        requestId: request.id,
        formId: request.payload?.formId,
        notificationStatus:
          status === "sent" || status === "failed" ? status : "queued",
        replayed,
      },
    };
  }
  private async normalize(form: any, submission: ICrmRequestSubmission) {
    const crm = this.service.modules.crm;
    const filter = (
      column: string,
      value: string | string[],
      method: "eq" | "inArray" = "eq",
    ): FindServiceProps => ({
      params: { filters: { and: [{ column, method, value }] } },
    });
    const stepLinks = await crm.formsToSteps.find(filter("formId", form.id));
    if (!stepLinks.length)
      throw new Error("Configuration error. CRM Form has no Steps");
    const stepIds = [
      ...new Set<string>(stepLinks.map((link: any) => link.stepId)),
    ];
    const steps = await crm.step.find(filter("id", stepIds, "inArray"));
    const inputsLinks = await crm.stepsToInputs.find(
      filter("stepId", stepIds, "inArray"),
    );
    const inputIds = [
      ...new Set<string>(inputsLinks.map((link: any) => link.inputId)),
    ];
    let inputs;
    if (inputIds.length) {
      inputs = await crm.input.find(filter("id", inputIds, "inArray"));
    } else {
      inputs = [];
    }
    const posted = new Map<string, Map<string, ICrmRequestInput>>();
    for (const step of submission.steps) {
      if (!stepIds.includes(step.id) || posted.has(step.id))
        throw new Error(
          "Validation error. CRM Step does not belong to this Form or is duplicated",
        );
      const values = new Map<string, ICrmRequestInput>();
      for (const input of step.inputs) {
        if (
          values.has(input.id) ||
          !inputsLinks.some(
            (link: any) => link.stepId === step.id && link.inputId === input.id,
          )
        )
          throw new Error(
            "Validation error. CRM Input does not belong to this Step or is duplicated",
          );
        values.set(input.id, input);
      }
      posted.set(step.id, values);
    }
    const result: any[] = [];
    for (const link of stepLinks) {
      const step = steps.find((row: any) => row.id === link.stepId);
      if (!step) throw new Error("Configuration error. CRM Step not found");
      const fields: any[] = [];
      for (const inputLink of inputsLinks.filter(
        (row: any) => row.stepId === step.id,
      )) {
        const input = inputs.find((row: any) => row.id === inputLink.inputId);
        if (!input) throw new Error("Configuration error. CRM Input not found");
        const value = posted.get(step.id)?.get(input.id);
        const kind =
          input.variant?.startsWith("select") || input.type === "select"
            ? "option"
            : input.variant?.startsWith("number") || input.type === "number"
              ? "number"
              : input.variant?.startsWith("checkbox") ||
                  input.type === "boolean" ||
                  input.type === "checkbox"
                ? "boolean"
                : "string";
        const suppliedKeys = value
          ? ["string", "number", "boolean", "option"].filter(
              (key) => value[key as keyof ICrmRequestInput] !== undefined,
            )
          : [];
        if (suppliedKeys.some((key) => key !== kind))
          throw new Error(
            "Validation error. CRM Input value has an invalid type",
          );
        const provided = value?.[kind as keyof ICrmRequestInput];
        if (
          input.isRequired &&
          (provided === undefined ||
            provided === "" ||
            (typeof provided === "string" && !provided.trim()))
        )
          throw new Error("Validation error. A required CRM Input is missing");
        let option: any;
        if (kind === "option" && value?.option !== undefined) {
          const optionId =
            typeof value.option === "string" ? value.option : value.option.id;
          const links = await crm.inputsToOptions.find(
            filter("inputId", input.id),
          );
          if (!links.some((row: any) => row.optionId === optionId))
            throw new Error(
              "Validation error. CRM Option does not belong to this Input",
            );
          option = await crm.option.findById({ id: optionId });
          if (!option)
            throw new Error("Configuration error. CRM Option not found");
        }
        fields.push({
          ...input,
          ...(kind === "option"
            ? option
              ? { option }
              : {}
            : provided !== undefined
              ? { [kind]: provided }
              : {}),
        });
      }
      result.push({ ...step, inputs: fields });
    }
    return { ...form, steps: result };
  }
}
