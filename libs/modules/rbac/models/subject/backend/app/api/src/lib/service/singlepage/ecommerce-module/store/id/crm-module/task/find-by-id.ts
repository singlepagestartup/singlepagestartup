import type {
  ICrmWorkspaceTaskDetail,
  ICrmWorkspaceTaskDetailQuery,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { deliveredOrderWorkFile } from "@sps/ecommerce/models/order/sdk/model";
import type { Service as Subject } from "../../../../../index";
import { criteria } from "../../../../../ecommerce/customer-work/utils";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, input: ICrmWorkspaceTaskDetailQuery) {
    const { canReadCosts, canManageTasks } =
      await this.subject.storeAccess.taskAccess(actorId, input.storeId);
    const tasks = this.subject.modules.crm.task;
    const task = await tasks.get(input);
    await this.subject.storeTaskAccess.assertTaskAccess(
      task,
      actorId,
      canManageTasks,
    );
    const [
      funnel,
      history,
      channel,
      stageStates,
      visitedStageIds,
      awaitingManager,
    ] = await Promise.all([
      tasks.getFunnel(input),
      tasks.history(input),
      this.subject.customerWork.workspaceChannel(task),
      this.subject.modules.crm.tasksToStages.stageStates(task.id),
      this.subject.modules.crm.tasksToStages.visitedStageIds(
        task.id,
        task.revision,
      ),
      this.subject.customerWork.isAwaitingManager(task),
    ]);
    const [shown] = await this.subject.storeTaskRows.taskRows(
      [task],
      channel?.chatId ?? null,
    );
    let order: ICrmWorkspaceTaskDetail["order"];
    if (task.orderId) {
      const entity = await this.subject.modules.ecommerce.order.findById({
        id: task.orderId,
      });
      if (entity) {
        order = { id: entity.id, status: entity.status, paymentStatus: null };
        const work = await this.subject.storeTaskThread.taskOrderWork(task);
        if (work?.paid) {
          order.paymentStatus = "paid";
        }
        if (work?.kind === "individual-service") {
          order.workState = work.state;
          order.originalDelivered = Boolean(deliveredOrderWorkFile(work));
        }
        if (work?.kind === "physical-order") {
          order.fulfillment = {
            state: work.state,
            trackingNumber: work.fulfillment.find(
              (event) => event.stage === "in-transit",
            )?.trackingNumber,
            canFulfill:
              task.assigneeId === actorId &&
              task.assigneeKind === "human" &&
              Boolean(work.paid),
          };
        }
      }
    }
    let thread: ICrmWorkspaceTaskDetail["thread"];
    if (channel) {
      const [profile] =
        await this.subject.module.subjectsToSocialModuleProfiles.find(
          criteria({ subjectId: actorId, variant: "default" }),
        );
      thread = {
        id: channel.threadId,
        title: channel.title || "Обсуждение задачи",
        chatId: channel.chatId,
        canSend: await this.subject.taskChat.canSendTaskChat(
          actorId,
          task,
          canManageTasks,
          funnel.kind,
        ),
        actorProfileId:
          profile &&
          (
            await this.subject.modules.social.profilesToChats.find(
              criteria({
                chatId: channel.chatId,
                profileId: profile.socialModuleProfileId,
              }),
            )
          ).length
            ? profile.socialModuleProfileId
            : undefined,
      };
    }
    const assignmentCandidates = canManageTasks
      ? await this.subject.storeTaskAssignment.assignmentCandidates(
          actorId,
          task,
          channel,
          funnel.kind,
        )
      : undefined;
    let costs:
      | {
          id: string;
          title: string;
          status: string;
          amount: string;
          transfer?: string;
        }[]
      | undefined;
    if (canReadCosts) {
      const { items: receipts } =
        await this.subject.module.subjectsToBillingModuleTransactions.history(
          input.storeId,
          undefined,
          input.taskId,
        );
      const currencies = new Map(
        await Promise.all(
          [...new Set(receipts.map((receipt) => receipt.currencyId))].map(
            async (id) => {
              const currency =
                await this.subject.modules.billing.currency.findById({ id });
              return [id, currency?.symbol || currency?.title || id] as const;
            },
          ),
        ),
      );
      const states = {
        held: "Зарезервировано",
        released: "Возвращено",
        settled: "Рассчитано",
        posted: "Проведено",
      };
      costs = receipts.map((receipt) => ({
        id: receipt.id,
        title: receipt.kind === "transfer" ? "Перевод" : "Резерв средств",
        status: states[receipt.state],
        amount: `${receipt.amount} ${currencies.get(receipt.currencyId)}`,
        transfer:
          receipt.kind === "transfer"
            ? `${receipt.senderWalletId} → ${receipt.recipientWalletId}`
            : undefined,
      }));
    }
    return {
      task: shown,
      funnel,
      stageStates,
      visitedStageIds,
      awaitingManager,
      history: {
        ...history,
        items: history.items.map(({ detail, ...event }) => {
          const { publicationId: _publicationId, ...shown } = detail;
          if (event.kind === "migrated") {
            return { ...event, detail: { ...shown, reason: undefined } };
          }
          return { ...event, detail: shown };
        }),
      },
      order,
      thread,
      assignmentCandidates,
      costs,
      canManageTasks,
    };
  }
}
