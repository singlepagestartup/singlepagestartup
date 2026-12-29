import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { storeSectionHref } from "../../../ecommerce-module/store/paths";
import { Select } from "@sps/ui-adapter";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  canInvoiceApprovedResult,
  linearFunnelDefinition,
  stageSchema,
  serviceFunnelAssignee,
  type IFunnelDefinition,
  type IFunnelStage,
  type TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";
import type {
  ICrmWorkspaceFunnel,
  IStoreTaskOptions,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Field,
  TextField,
} from "../../../../../subject-me-crm-module-store-workspace/Fields";
import { hasStatus } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { FunnelError } from "../StoreScope";
import { variant as createVariant } from "../create/interface";
import { variant as editVariant } from "../edit/interface";
import { StageEditor, type IStageEdit } from "./StageEditor";
import { RemoveStageDialog } from "./RemoveStageDialog";
import { StageList } from "./StageList";

const kinds: Record<TFunnelKind, string> = {
  consultation: "Консультация",
  "individual-service": "Индивидуальная услуга",
  "physical-order": "Физический заказ",
};

type TFeedback = {
  scope: "stage" | "settings";
  message: string;
  error?: boolean;
};

interface IFunnelSettingsDraft {
  name?: string;
  goal?: string;
  applicability?: string;
  serviceAssigneeId?: string;
  maintenanceSourceId?: string;
}

interface IEditorProps {
  subjectId: string;
  storeId: string;
  storeSlug: string;
  language: string;
  initial?: ICrmWorkspaceFunnel;
  options: IStoreTaskOptions;
  onCreated?: (funnel: ICrmWorkspaceFunnel) => void;
  readFunnel?: () => Promise<ICrmWorkspaceFunnel>;
}

function newStage(): IFunnelStage {
  return {
    id: crypto.randomUUID(),
    name: "Новый этап",
    instruction: "",
    actions: [],
  };
}

function editedStage(stage: IFunnelStage, edit?: IStageEdit): IFunnelStage {
  if (!edit) return stage;
  const { waiting, reasoning, ...fields } = edit;
  const next = { ...stage, ...fields };
  if ("waiting" in edit) {
    next.waiting = waiting && {
      expectedEvent: "message",
      reminderSeconds: [],
      completionEvidence: [],
      ...stage.waiting,
      ...waiting,
    };
  }
  if (next.provider && "reasoning" in edit) {
    next.provider = { ...next.provider, reasoning };
  }
  return next;
}

export function Editor({
  storeId,
  storeSlug,
  language,
  initial,
  options,
  subjectId,
  onCreated,
  readFunnel,
}: IEditorProps) {
  const { mutateAsync: createFunnel } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate({});
  const { mutateAsync: updateSettings } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate(
      {},
    );
  const { mutateAsync: createStage } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate(
      {},
    );
  const { mutateAsync: updateStage } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate(
      {},
    );
  const { mutateAsync: persistMove } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate(
      {},
    );
  const { mutateAsync: deleteStage } =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete(
      {},
    );
  const [saved, setSaved] = useState<ICrmWorkspaceFunnel>();
  const funnel =
    saved && (!initial || saved.revision > initial.revision) ? saved : initial;
  const [settings, setSettings] = useState<IFunnelSettingsDraft>({});
  function changeSetting(field: keyof IFunnelSettingsDraft) {
    return (value: string) =>
      setSettings((current) => ({ ...current, [field]: value }));
  }
  const name = settings.name ?? funnel?.name ?? "";
  const applicability =
    settings.applicability ?? funnel?.definition.applicability ?? "";
  const goal = settings.goal ?? funnel?.definition.goal ?? "";
  const serviceAssigneeId =
    settings.serviceAssigneeId ??
    (funnel && serviceFunnelAssignee(funnel.definition)) ??
    "";
  const maintenanceSourceId =
    settings.maintenanceSourceId ??
    funnel?.definition.maintenanceSourceId ??
    "";
  const [newKind, setKind] = useState<TFunnelKind>("individual-service");
  const kind = funnel?.kind ?? newKind;
  const savedDefinition = useMemo(
    () =>
      funnel &&
      (funnel.kind === "individual-service"
        ? linearFunnelDefinition(funnel.definition)
        : funnel.definition),
    [funnel],
  );
  const savedStageIds = useMemo(
    () =>
      savedDefinition && new Set(savedDefinition.stages.map(({ id }) => id)),
    [savedDefinition],
  );
  const [drafts, setDrafts] = useState<IFunnelStage[]>(() =>
    initial ? [] : [newStage()],
  );
  const [selectedId, setSelectedId] = useState(
    () => savedDefinition?.stages[0].id ?? drafts[0].id,
  );
  const [changes, setChanges] = useState<Record<string, IStageEdit>>({});
  const stages = useMemo(
    () =>
      [
        ...(savedDefinition?.stages ?? []),
        ...drafts.filter((stage) => !savedStageIds?.has(stage.id)),
      ].map((stage) => editedStage(stage, changes[stage.id])),
    [changes, drafts, savedDefinition, savedStageIds],
  );
  const selected = stages.find((stage) => stage.id === selectedId) ?? stages[0];
  const previous = stages
    .slice(0, stages.indexOf(selected))
    .reverse()
    .find((stage) => !stage.archived);
  const [removing, setRemoving] = useState<IFunnelStage>();
  const [pending, setPending] = useState<TFeedback["scope"]>();
  const [feedback, setFeedback] = useState<TFeedback>();
  const [saveDenied, setSaveDenied] = useState(false);
  const createOperationKey = useRef<string>(undefined);
  const busy = useRef(false);
  const locked = Boolean(pending || saveDenied);
  const scope = useMemo(
    () => (funnel ? { storeId, funnelId: funnel.id } : undefined),
    [funnel, storeId],
  );
  function patchStage(patch: IStageEdit) {
    setChanges((current) => {
      const previous = current[selected.id];
      const next = { ...previous, ...patch };
      if (patch.waiting)
        next.waiting = { ...previous?.waiting, ...patch.waiting };
      if ("provider" in patch) delete next.reasoning;
      return { ...current, [selected.id]: next };
    });
    setFeedback(undefined);
  }

  function addStage() {
    const stage = newStage();
    setDrafts((current) => [...current, stage]);
    setSelectedId(stage.id);
    setFeedback(undefined);
  }

  function prepareStage(stage: IFunnelStage, assigneeId = serviceAssigneeId) {
    if (kind === "individual-service") {
      if (!assigneeId) throw new Error("Выберите ИИ-сотрудника для воронки.");
      return stageSchema.parse({
        ...stage,
        defaultAssigneeSubjectId: assigneeId,
      });
    }
    const original = savedDefinition?.stages.find(
      (item) => item.id === stage.id,
    );
    if (
      !stage.archived &&
      !stage.behavior &&
      !stage.defaultAssigneeSubjectId &&
      (!original || original.archived || original.defaultAssigneeSubjectId)
    ) {
      throw new Error("Выберите сотрудника для этапа.");
    }
    return stageSchema.parse(stage);
  }

  const persist = useCallback(
    async (
      save: () => Promise<{ data: ICrmWorkspaceFunnel }>,
      location: TFeedback["scope"],
      message: string,
    ) => {
      if (busy.current || locked) return;
      busy.current = true;
      setPending(location);
      setFeedback(undefined);
      try {
        const result = await save();
        setSaved(result.data);
        setFeedback({ scope: location, message });
        return result.data;
      } catch (failure) {
        if (hasStatus(failure, 401, 403)) setSaveDenied(true);
        const message =
          failure instanceof Error
            ? failure.message
            : "Не удалось сохранить изменения.";
        setFeedback({
          scope: location,
          error: true,
          message:
            hasStatus(failure, 409) &&
            message.includes("Reload the funnel before saving")
              ? "Не удалось сохранить изменения. Попробуйте сохранить ещё раз."
              : message,
        });
        return undefined;
      } finally {
        busy.current = false;
        setPending(undefined);
      }
    },
    [locked],
  );

  const persistEdit = useCallback(
    (
      edit: (
        latest: ICrmWorkspaceFunnel,
      ) => Promise<{ data: ICrmWorkspaceFunnel }>,
      location: TFeedback["scope"],
      message: string,
    ) =>
      persist(
        async () => {
          if (!funnel) throw new Error("Не удалось загрузить воронку.");
          const fresh = readFunnel ? await readFunnel() : funnel;
          return edit(fresh.revision >= funnel.revision ? fresh : funnel);
        },
        location,
        message,
      ),
    [persist, funnel, readFunnel],
  );

  async function submitSettings() {
    if (!name.trim()) {
      setFeedback({
        scope: "settings",
        error: true,
        message: "Введите название воронки.",
      });
      return;
    }
    if (kind === "individual-service" && !serviceAssigneeId) {
      setFeedback({
        scope: "settings",
        error: true,
        message: "Выберите ИИ-сотрудника для воронки.",
      });
      return;
    }
    let saved: ICrmWorkspaceFunnel | undefined;
    if (scope) {
      saved = await persistEdit(
        (latest) =>
          updateSettings({
            id: subjectId,
            data: {
              ...scope,
              ...settings,
              expectedRevision: latest.revision,
              name: settings.name ?? latest.name,
              ...(settings.maintenanceSourceId !== undefined && {
                maintenanceSourceId:
                  settings.maintenanceSourceId.trim() || null,
              }),
            },
          }),
        "settings",
        "Настройки воронки сохранены.",
      );
    } else {
      const prepared: IFunnelStage[] = [];
      for (const stage of stages) {
        try {
          prepared.push(prepareStage(stage));
        } catch (error) {
          setSelectedId(stage.id);
          setFeedback({
            scope: "stage",
            error: true,
            message: (error as Error).message,
          });
          return;
        }
      }
      createOperationKey.current ??= crypto.randomUUID();
      const definition: IFunnelDefinition = {
        ...(kind !== "individual-service" && { applicability }),
        goal,
        maintenanceSourceId: maintenanceSourceId.trim() || undefined,
        initialStageId: prepared.find((stage) => !stage.archived)!.id,
        stages: prepared,
      };
      saved = await persist(
        () =>
          createFunnel({
            id: subjectId,
            data: {
              storeId,
              kind,
              name,
              operationKey: createOperationKey.current,
              definition:
                kind === "individual-service"
                  ? linearFunnelDefinition(definition)
                  : definition,
            },
          }),
        "settings",
        "Воронка сохранена.",
      );
      if (saved) {
        setDrafts([]);
        setChanges({});
        setSelectedId(saved.definition.initialStageId);
        onCreated?.(saved);
      }
    }
    if (saved) setSettings({});
  }

  async function saveStage() {
    if (!scope || !funnel) return;
    const saved = await persistEdit(
      (latest) => {
        const existing = latest.definition.stages.find(
          ({ id }) => id === selected.id,
        );
        if (!existing && savedStageIds?.has(selected.id)) {
          throw new Error("Этап удалён.");
        }
        const stage = prepareStage(
          editedStage(existing ?? selected, changes[selected.id]),
          serviceFunnelAssignee(latest.definition) ?? "",
        );
        const write = existing ? updateStage : createStage;
        return write({
          id: subjectId,
          data: { ...scope, expectedRevision: latest.revision, stage },
        });
      },
      "stage",
      "Этап сохранён.",
    );
    if (saved) {
      setDrafts((current) => current.filter((item) => item.id !== selected.id));
      setChanges((current) => {
        const updated = { ...current };
        delete updated[selected.id];
        return updated;
      });
    }
  }

  const moveStage = useCallback(
    async (id: string, targetId: string) => {
      if (id === targetId || locked) return;
      if (scope) {
        if (!savedStageIds?.has(id) || !savedStageIds.has(targetId)) return;
        await persistEdit(
          (latest) =>
            persistMove({
              id: subjectId,
              data: {
                ...scope,
                expectedRevision: latest.revision,
                stageId: id,
                targetStageId: targetId,
              },
            }),
          "stage",
          "Порядок этапов сохранён.",
        );
        return;
      }
      setDrafts((current) => {
        const next = [...current];
        const from = next.findIndex((s) => s.id === id);
        const to = next.findIndex((s) => s.id === targetId);
        if (from < 0 || to < 0) return current;
        next.splice(to, 0, ...next.splice(from, 1));
        return next;
      });
    },
    [locked, persistMove, persistEdit, savedStageIds, scope, subjectId],
  );

  const selectStage = useCallback((id: string) => {
    setSelectedId(id);
    setFeedback((current) =>
      current?.scope === "stage" ? undefined : current,
    );
  }, []);

  const canRemove = (
    savedStageIds?.has(selected.id) ? savedDefinition!.stages : stages
  ).some((stage) => stage.id !== selected.id && !stage.archived);
  function requestRemoval() {
    if (locked || !canRemove) return;
    setFeedback(undefined);
    setRemoving(selected);
  }

  async function removeStage(targetStageId: string) {
    if (locked || !removing) return;
    if (!savedStageIds?.has(removing.id)) {
      setDrafts((current) =>
        current.filter((stage) => stage.id !== removing.id),
      );
      setSelectedId(targetStageId);
      setRemoving(undefined);
      return;
    }
    if (!scope) return;
    const saved = await persistEdit(
      (latest) =>
        deleteStage({
          id: subjectId,
          data: {
            ...scope,
            expectedRevision: latest.revision,
            stageId: removing.id,
            targetStageId,
          },
        }),
      "stage",
      "Этап удалён.",
    );
    if (saved) {
      setDrafts((current) =>
        current.filter((stage) => stage.id !== removing.id),
      );
      setSelectedId(targetStageId);
      setRemoving(undefined);
    }
  }

  function feedbackFor(location: TFeedback["scope"]) {
    if (!feedback || feedback.scope !== location) return null;
    return (
      <p
        role={feedback.error ? "alert" : "status"}
        className={
          feedback.error
            ? "text-sm text-destructive"
            : "text-sm text-muted-foreground"
        }
      >
        {feedback.message}
      </p>
    );
  }

  const employeesUrl = storeSectionHref(language, storeSlug, "employees");

  if (saveDenied) {
    return (
      <FunnelError
        language="ru"
        message="Нет доступа к редактированию этой воронки."
      />
    );
  }

  return (
    <section
      data-module="crm"
      data-model={funnel ? "funnel" : undefined}
      data-id={funnel?.id}
      data-variant={initial ? editVariant : createVariant}
      lang="ru"
      className="grid min-w-0 gap-4"
      aria-labelledby="crm-editor-title"
      aria-busy={Boolean(pending)}
    >
      <div className={`${settingsFormStyles.panel} grid gap-4`}>
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              id="crm-editor-title"
              className="text-2xl font-semibold tracking-tight"
            >
              {initial ? "Редактор воронки" : "Новая воронка"}
            </h1>
          </div>
          <button
            type="button"
            className={settingsFormStyles.primary}
            disabled={locked}
            onClick={() => void submitSettings()}
          >
            {pending === "settings"
              ? "Сохраняем…"
              : funnel
                ? "Сохранить настройки"
                : "Создать воронку"}
          </button>
        </header>
        {feedbackFor("settings")}
        <fieldset
          disabled={locked}
          className="grid min-w-0 gap-3 sm:grid-cols-2"
        >
          <TextField
            label="Название воронки"
            value={name}
            onChange={changeSetting("name")}
          />
          <Field label="Тип воронки">
            <Select
              ui="shadcn"
              className={settingsFormStyles.field}
              value={kind}
              disabled={Boolean(funnel?.id)}
              onValueChange={(selectedValue) => {
                if (
                  selected.ongoingChat &&
                  selectedValue !== "individual-service"
                ) {
                  patchStage({ ongoingChat: undefined });
                }
                setKind(selectedValue as TFunnelKind);
              }}
              options={Object.entries(kinds).map(([id, title]) => ({
                value: id,
                label: title,
              }))}
            />
          </Field>
          {kind === "individual-service" && (
            <Field label="ИИ-сотрудник воронки">
              <Select
                ui="shadcn"
                className={settingsFormStyles.field}
                value={serviceAssigneeId}
                placeholder="Выберите ИИ-сотрудника"
                options={options.participants
                  .filter(({ kind }) => kind === "ai")
                  .map(({ id, name }) => ({ value: id, label: name }))}
                onValueChange={changeSetting("serviceAssigneeId")}
              />
            </Field>
          )}
          {kind !== "individual-service" && (
            <TextField
              label="Когда применять"
              value={applicability}
              multiline
              onChange={changeSetting("applicability")}
            />
          )}
          <TextField
            label="Цель воронки"
            value={goal}
            multiline
            onChange={changeSetting("goal")}
          />
          {kind === "consultation" && (
            <TextField
              label="ID источника для фоновой индексации"
              value={maintenanceSourceId}
              onChange={changeSetting("maintenanceSourceId")}
            />
          )}
        </fieldset>
      </div>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <StageList
          stages={stages}
          selectedId={selected.id}
          disabled={locked}
          savedStageIds={savedStageIds}
          onSelect={selectStage}
          onMove={moveStage}
          onAdd={addStage}
        />
        <section className={`${settingsFormStyles.panel} grid min-w-0 gap-4`}>
          <fieldset disabled={locked} className="grid min-w-0 gap-4">
            <StageEditor
              employeesUrl={employeesUrl}
              kind={kind}
              language={language}
              key={selected.id}
              singleStage={
                stages.filter((stage) => !stage.archived).length === 1
              }
              canInvoiceOnApproval={canInvoiceApprovedResult(previous)}
              stage={
                kind === "individual-service"
                  ? {
                      ...selected,
                      defaultAssigneeSubjectId: serviceAssigneeId || undefined,
                    }
                  : selected
              }
              options={options}
              onChange={patchStage}
              canSave={
                !locked &&
                !selected.archived &&
                (kind !== "individual-service" ||
                  !funnel ||
                  serviceAssigneeId ===
                    serviceFunnelAssignee(funnel.definition))
              }
              onSave={scope ? saveStage : undefined}
              canRemove={canRemove}
              onRemove={requestRemoval}
            />
          </fieldset>
          {!removing && feedbackFor("stage")}
        </section>
        {removing && (
          <RemoveStageDialog
            stage={removing}
            persisted={Boolean(savedStageIds?.has(removing.id))}
            stages={
              savedStageIds?.has(removing.id) ? savedDefinition!.stages : stages
            }
            pending={Boolean(pending)}
            disabled={locked}
            error={feedback?.error ? feedback.message : undefined}
            onClose={() => {
              setRemoving(undefined);
              setFeedback(undefined);
            }}
            onConfirm={removeStage}
          />
        )}
      </div>
    </section>
  );
}
