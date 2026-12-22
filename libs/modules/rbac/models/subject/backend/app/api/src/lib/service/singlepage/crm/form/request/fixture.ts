import { randomUUID } from "node:crypto";
import type { IExecuteProps as INotifyProps } from "../../../notify";
import { Service } from "./index";

export function createRequestSubmissionFixture(
  notify = jest.fn<unknown, [INotifyProps]>(),
) {
  const [
    subjectId,
    formId,
    stepA,
    stepB,
    textId,
    noteId,
    optionId,
    selectId,
    numberId,
    submissionId,
  ] = Array.from({ length: 10 }, () => randomUUID());
  const form = { id: formId, title: { en: "Live support title" } };
  const notificationTemplate = {
    id: "template",
    title: "Request",
    variant: "generate-telegram-crm-form-request-created-admin",
  };
  const records = new Map<string, any>();
  const input = [
    {
      id: textId,
      variant: "text-default",
      isRequired: true,
      title: { en: "Live text label" },
    },
    {
      id: noteId,
      variant: "textarea-default",
      isRequired: true,
      title: { en: "Live notes" },
    },
    {
      id: selectId,
      variant: "select-option-default",
      isRequired: true,
      title: { en: "Live option" },
    },
    {
      id: numberId,
      variant: "number-default",
      isRequired: false,
      title: { en: "Live amount" },
    },
  ];
  const repository = {
    findSubmission: jest.fn(async ({ key, digest }: any) => {
      const record = records.get(key);
      if (record && record.payload.submissionDigest !== digest) {
        throw new Error("different values");
      }
      return record;
    }),
    submit: jest.fn(
      async (
        { key, digest, payload }: any,
        onSaved?: (id: string) => Promise<void>,
      ) => {
        if (records.has(key)) {
          return { request: records.get(key), created: false };
        }
        const request = {
          id: randomUUID(),
          payload: {
            ...payload,
            submissionDigest: digest,
            notificationStatus: "failed",
          },
        };
        records.set(key, request);
        try {
          await onSaved?.(request.id);
        } catch (error) {
          records.delete(key);
          throw error;
        }
        return { request, created: true };
      },
    ),
    scheduleSubmissionNotifications: jest.fn(async ({ key }: any, schedule) => {
      const record = records.get(key);
      const { status, retry } = await schedule(
        record,
        record.payload.notificationRetry,
      );
      record.payload.notificationStatus = status;
      record.payload.notificationRetry = retry;
      return record;
    }),
  };
  const find = (rows: any[]) => jest.fn(async () => rows);
  const deps = {
    notify,
    repository: {
      db: { transaction: <T>(run: (tx: object) => Promise<T>) => run({}) },
    },
    customerWork: { openFromForm: jest.fn() },
    findById: jest.fn(async () => ({ id: subjectId })),
    modules: {
      ecommerce: {
        storesToCrmModuleFunnels: {
          resolveFormIntake: jest.fn().mockResolvedValue(undefined),
        },
      },
      crm: {
        form: {
          findById: jest.fn(async () => form),
          submit: repository.submit,
        },
        formsToSteps: { find: find([{ stepId: stepA }, { stepId: stepB }]) },
        step: {
          find: find([
            { id: stepA, title: { en: "First step" } },
            { id: stepB, title: { en: "Second step" } },
          ]),
        },
        stepsToInputs: {
          find: find([
            { stepId: stepA, inputId: textId },
            { stepId: stepA, inputId: selectId },
            { stepId: stepB, inputId: noteId },
            { stepId: stepB, inputId: numberId },
          ]),
        },
        input: { find: find(input) },
        inputsToOptions: { find: find([{ inputId: selectId, optionId }]) },
        option: {
          findById: jest.fn(async () => ({
            id: optionId,
            title: { en: "Live chosen option" },
          })),
        },
        request: repository,
      },
      notification: {
        template: {
          find: find([notificationTemplate]),
        },
      },
    },
    module: {
      subjectsToEcommerceModuleStores: { find: find([]) },
      role: { find: find([{ id: "admin" }]) },
      subjectsToRoles: { find: find([{ subjectId: "admin-subject" }]) },
    },
  };
  const data = {
    submissionId,
    steps: [
      {
        id: stepA,
        inputs: [
          { id: textId, string: "User text" },
          { id: selectId, option: optionId },
        ],
      },
      {
        id: stepB,
        inputs: [
          { id: noteId, string: "Second step notes" },
          { id: numberId, number: 42 },
        ],
      },
    ],
  };
  return {
    deps,
    repository,
    props: { subjectId, crmModuleFormId: formId, data },
    service: new Service(deps as any),
    input,
    notificationTemplate,
  };
}
