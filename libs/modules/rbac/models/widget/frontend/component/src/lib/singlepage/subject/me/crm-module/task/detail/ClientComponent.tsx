"use client";

import { StoreDetailSkeleton } from "../../../ecommerce-module/store/Skeleton";
import { variant } from "./interface";
import { MoveRight } from "lucide-react";
import { useRef, useState } from "react";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { type IStoreMembership } from "@sps/rbac/models/subject/sdk/model";
import {
  StoreSection,
  type IStoreSectionContentProps,
} from "../../../ecommerce-module/store/StoreSection";
import { StoreSectionStatus } from "../../../ecommerce-module/store/StoreSectionStatus";
import { MoveDialog } from "../../../../../subject-me-crm-module-store-workspace/MoveDialog";
import { secondaryClass } from "../../../../../subject-me-crm-module-store-workspace/primitives";
import {
  hasStatus,
  manualActions,
} from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { TaskOverview } from "./TaskOverview";
import { TaskAssignee } from "./TaskAssignee";
import { TaskConversation } from "./TaskConversation";

interface IClientProps extends IStoreSectionContentProps {
  crmModuleTaskId: string;
}

interface ITaskForStoreProps {
  subjectId: string;
  store: IStoreMembership;
  taskId: string;
  language: string;
  orderId?: string;
}

export function TaskForStore({
  subjectId,
  store,
  taskId,
  orderId,
  language,
}: ITaskForStoreProps) {
  const detail = subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindById({
    id: subjectId,
    ecommerceModuleStoreId: store.id,
    crmModuleTaskId: taskId,
  });
  return (
    <TaskForStoreView
      subjectId={subjectId}
      store={store}
      taskId={taskId}
      orderId={orderId}
      language={language}
      detail={detail}
    />
  );
}

interface ITaskForStoreViewProps extends ITaskForStoreProps {
  detail: ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindById
  >;
}

function TaskForStoreView({
  subjectId,
  store,
  taskId,
  orderId,
  language,
  detail,
}: ITaskForStoreViewProps) {
  const [moveOpen, setMoveOpen] = useState(false);
  const moveButton = useRef<HTMLButtonElement>(null);
  const [moveFailure, setMoveFailure] = useState("");
  const assignmentWrite =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate(
      {},
    );
  const fulfillmentWrite =
    subjectApi.ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate(
      {},
    );
  const transitionWrite =
    subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate(
      {},
    );
  const pending =
    assignmentWrite.isPending ||
    fulfillmentWrite.isPending ||
    transitionWrite.isPending;
  const ru = language === "ru";

  if (hasStatus(detail.error, 401, 403, 404)) {
    return (
      <p role="alert">{ru ? "Задача недоступна." : "Task unavailable."}</p>
    );
  }
  if (!detail.data && detail.isError) {
    return (
      <div className="grid gap-3">
        <p role="alert">
          {ru ? "Не удалось загрузить задачу." : "Could not load the task."}
        </p>
        <button
          type="button"
          onClick={() => void detail.refetch()}
          className={`${secondaryClass} w-fit`}
        >
          {ru ? "Повторить" : "Retry"}
        </button>
      </div>
    );
  }
  if (!detail.data) {
    return <StoreDetailSkeleton language={language} />;
  }

  const data = detail.data;
  const { task, thread } = data;
  const stages = data.funnel.definition.stages;
  const stage = stages.find(({ id }) => id === task.stageId);
  const canManageOpenTask = data.canManageTasks && task.status !== "closed";
  const serviceChat = data.funnel.kind === "individual-service";
  const canMove =
    canManageOpenTask &&
    (serviceChat
      ? task.assigneeKind === "human" &&
        task.assigneeId === subjectId &&
        data.assignmentCandidates?.some(({ id }) => id === subjectId) &&
        (!task.expectedEvent || task.expectedEvent === "message")
      : manualActions(stage).length > 0);
  const nextStage = serviceChat
    ? stages.find(
        ({ id, archived }) =>
          !archived &&
          (data.stageStates?.[id] === "pending" ||
            data.stageStates?.[id] === "required"),
      )
    : undefined;
  const conversation = (
    <TaskConversation
      key={`${store.id}:${taskId}:${subjectId}`}
      subjectId={subjectId}
      storeId={store.id}
      taskId={taskId}
      thread={thread}
      language={language}
    />
  );
  const assign: React.ComponentProps<typeof TaskAssignee>["onAssign"] = async (
    assignment,
  ) => {
    try {
      await assignmentWrite.mutateAsync({ id: subjectId, data: assignment });
    } catch (error) {
      if (hasStatus(error, 409)) await detail.refetch();
      throw error;
    }
  };
  if (orderId) {
    return data.order?.id === orderId ? conversation : null;
  }
  return (
    <>
      {moveFailure && (
        <p role="alert" className="text-sm text-destructive">
          {moveFailure}
        </p>
      )}
      <TaskOverview
        language={language}
        storeSlug={store.slug}
        detail={data}
        commandPending={pending}
        onAssign={assign}
        onFulfill={(fulfillment) =>
          fulfillmentWrite.mutateAsync({ id: subjectId, data: fulfillment })
        }
        moveAction={
          canMove && (
            <button
              type="button"
              ref={moveButton}
              className={secondaryClass}
              disabled={pending}
              onClick={() => setMoveOpen(true)}
            >
              <MoveRight aria-hidden="true" className="size-4" />
              {ru ? "Сменить этап" : "Move task"}
            </button>
          )
        }
        thread={conversation}
      />
      {moveOpen && (
        <MoveDialog
          variant={variant}
          task={task}
          stages={stages}
          serviceAdvance={
            serviceChat ? { nextStageName: nextStage?.name } : undefined
          }
          onClose={() => setMoveOpen(false)}
          onRestoreFocus={() => moveButton.current?.focus()}
          onSubmit={(transition) => {
            setMoveOpen(false);
            setMoveFailure("");
            void transitionWrite
              .mutateAsync({ id: subjectId, data: transition })
              .catch(() => {
                setMoveFailure(
                  ru
                    ? "Не удалось сменить этап задачи."
                    : "Could not move the task.",
                );
              });
          }}
        />
      )}
    </>
  );
}

export function ClientComponent({
  widgetId,
  crmModuleTaskId,
  ecommerceModuleStore,
  language,
}: IClientProps) {
  const ru = language === "ru";
  return (
    <StoreSection
      skeleton={<StoreDetailSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="tasks"
      taskAccess
    >
      {(session) =>
        session.access && crmModuleTaskId ? (
          <TaskForStore
            key={`${session.access.subjectId}:${crmModuleTaskId}`}
            taskId={crmModuleTaskId}
            language={language}
            subjectId={session.access.subjectId}
            store={session.access.store}
          />
        ) : (
          <StoreSectionStatus
            language={language}
            session={session}
            deniedMessage={ru ? "Задача недоступна." : "Task unavailable."}
          />
        )
      }
    </StoreSection>
  );
}
