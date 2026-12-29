import {
  and,
  eq,
  exists,
  inArray,
  notExists,
  or,
  type SQLWrapper,
} from "drizzle-orm";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/executions-to-social-module-messages/sdk/model";
import type { Repository } from "../../repository";

interface ILinkMessage {
  executionId: string;
  socialModuleMessageId: string;
  variant: "input" | "origin-input" | "output";
}

@injectable()
export class Service extends CRUDService<IModel> {
  async hasExecutionHistory(id: string): Promise<boolean> {
    const history = this.selectProjection("execution_history", undefined, true);
    await history.track({
      and: [{ column: "executionId", method: "eq", value: id }],
    });
    const [row] = await this.readQueries
      .select({ id: history.records.id })
      .from(history.records)
      .where(eq(history.records.executionId, id))
      .limit(1);
    return Boolean(row);
  }

  // A stage-output check reads the generated reply as its input and retains the
  // buyer's original message as origin-input. Technical executions retain an
  // event link, even when their prompt includes a Social message.
  async executionsForMessage(messageId: string) {
    const inputSource = this.readProjection("source_message_input");
    const input = inputSource.records;
    const originalSource = this.readProjection("source_message_origin");
    await originalSource.track();
    const original = originalSource.records;
    const eventSource = (await this.stageLinks()).readProjection(
      "source_technical_event",
    );
    const event = eventSource.records;
    await Promise.all([
      inputSource.track(),
      eventSource.track({
        and: [{ column: "variant", method: "eq", value: "event" }],
      }),
    ]);
    const query = this.readQueries;
    return {
      query: query
        .select({ executionId: input.executionId })
        .from(input)
        .where(
          and(
            eq(input.socialModuleMessageId, messageId),
            or(
              eq(input.variant, "origin-input"),
              and(
                eq(input.variant, "input"),
                notExists(
                  query
                    .select({ id: original.id })
                    .from(original)
                    .where(
                      and(
                        eq(original.executionId, input.executionId),
                        eq(original.variant, "origin-input"),
                      ),
                    ),
                ),
              ),
            ),
            notExists(
              query
                .select({ id: event.id })
                .from(event)
                .where(
                  and(
                    eq(event.executionId, input.executionId),
                    eq(event.variant, "event"),
                  ),
                ),
            ),
          ),
        ),
    };
  }

  private async stageLinks() {
    const { createService } =
      await import("@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap");
    return createService(this.appAssembly);
  }
  private async publishedStage(taskId: string, executionId: SQLWrapper) {
    const stageSource = (await this.stageLinks()).readProjection(
      "published_execution_stage",
    );
    await stageSource.track();
    const stage = stageSource.records;
    const TaskStageSource = this.appAssembly
      .getOrCreate(createModules)
      .crm.tasksToStages.readProjection("published_task_stage");
    const TaskStage = TaskStageSource.records;
    await TaskStageSource.track();
    return {
      query: this.readQueries
        .select({ id: stage.id })
        .from(stage)
        .innerJoin(TaskStage, and(eq(TaskStage.id, stage.crmModuleTaskStageId)))
        .where(
          and(
            eq(stage.executionId, executionId),
            eq(stage.variant, "origin-stage"),
            eq(TaskStage.taskId, taskId),
          ),
        ),
    };
  }
  async forSource(messageId: string) {
    const source = (await this.executionsForMessage(messageId)).query.as(
      "source_executions",
    );
    return this.readQueries
      .selectDistinct({ executionId: source.executionId })
      .from(source);
  }

  async hasPublishedOutput(eventId: string, taskId?: string) {
    const TableSource = this.readProjection("published_output");
    const Table = TableSource.records;
    const OriginSource = (await this.stageLinks()).readProjection(
      "published_origin",
    );
    const Origin = OriginSource.records;

    await Promise.all([TableSource.track(), OriginSource.track()]);
    const source = await this.executionsForMessage(eventId);

    const scoped = taskId
      ? await this.publishedStage(taskId, Table.executionId)
      : undefined;
    const [published] = await this.readQueries
      .select({ id: Table.id })
      .from(Table)
      .leftJoin(
        Origin,
        and(
          eq(Origin.executionId, Table.executionId),
          eq(Origin.variant, "event"),
        ),
      )
      .where(
        and(
          or(
            eq(Origin.crmModuleTaskStageId, eventId),
            inArray(Table.executionId, source.query),
          ),
          eq(Table.variant, "output"),
          scoped ? exists(scoped.query) : undefined,
        ),
      )
      .limit(1);
    return Boolean(published);
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  link(data: ILinkMessage): Promise<IModel> {
    return this.repository.withExecutionLock(data.executionId, async () => {
      const [existing] = await this.find({
        params: {
          filters: {
            and: [
              { column: "executionId", method: "eq", value: data.executionId },
              {
                column: "socialModuleMessageId",
                method: "eq",
                value: data.socialModuleMessageId,
              },
              { column: "variant", method: "eq", value: data.variant },
            ],
          },
          limit: 1,
        },
      });
      if (existing) {
        return existing;
      }
      return this.create({ data });
    });
  }
}
