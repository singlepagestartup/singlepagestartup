import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import type { ITaskWorkflow as CrmTask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { ICustomerWorkSkillSelectionScope } from "@sps/rbac/models/subject/sdk/model";
import type { Service as SubjectService } from "../../../index";

type TSkillStage = Pick<
  IFunnelStage,
  "id" | "name" | "output" | "archived" | "behavior"
>;

export interface ICustomerWorkSkillSelection {
  selectedSkillIds?: readonly string[];
  skillSelectionScope?: ICustomerWorkSkillSelectionScope;
}

export interface ISkillReferenceScope extends ICustomerWorkSkillSelection {
  assigneeId?: string;
  agentProfileId?: string;
  stage?: TSkillStage;
}

interface ISelectionTurn {
  speaker: "customer" | "staff" | "employee";
  text: string;
  attachments: { name: string; mimeType: string }[];
  current: boolean;
}

export type TSkillSelectionTrigger =
  "customer-message" | "staff-message" | "stage-entry" | "handback";

export interface ICustomerWorkSkillSelectionContext extends ICustomerWorkSkillSelectionScope {
  output?: IFunnelStage["output"];
  trigger: TSkillSelectionTrigger;
  question: string;
  messages: { role: "system" | "user"; content: string }[];
  authoredMessages: { text: string }[];
  candidates: {
    id: string;
    title: string;
    slug: string;
    description: string;
  }[];
}

export class SkillSelectionUnavailable extends Error {
  readonly reply: string;

  constructor(
    russian: boolean,
    readonly scope?: ICustomerWorkSkillSelectionScope,
  ) {
    super(
      "Conflict error. The selected skill is unavailable to the assigned agent",
    );
    this.reply = russian
      ? "Выбранный навык сейчас недоступен. Уточните задачу, чтобы продолжить."
      : "The selected skill is unavailable. Please clarify the task to continue.";
  }
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  applies(task: CrmTask, stage: TSkillStage | undefined, assigneeId?: string) {
    if (!stage) {
      return false;
    }
    return (
      task.status !== "closed" &&
      task.assigneeKind === "ai" &&
      Boolean(assigneeId && task.assigneeId === assigneeId) &&
      (!task.assignmentExpiresAt || task.assignmentExpiresAt > new Date()) &&
      stage.id === task.stageId &&
      !stage.archived &&
      !stage.behavior
    );
  }

  assertScope(
    task: CrmTask,
    stage: TSkillStage,
    scope: ICustomerWorkSkillSelectionScope,
  ) {
    if (
      !this.applies(task, stage, scope.assigneeId) ||
      stage.id !== scope.stageId ||
      task.publicationId !== scope.publicationId ||
      task.assignmentRevision !== scope.assignmentRevision
    ) {
      throw new Error(
        "Conflict error. The task changed before applying the skill selection",
      );
    }
  }

  async candidates(profileId: string, ids?: string[]) {
    return this.subject.modules.social.profilesToSkills.linkedSkills(
      profileId,
      ids,
    );
  }

  async selected(task: CrmTask, scope: ISkillReferenceScope, question: string) {
    const { assigneeId, agentProfileId, stage, selectedSkillIds } = scope;
    if (!selectedSkillIds?.length) {
      return [];
    }
    const russian = /\p{Script=Cyrillic}/u.test(
      `${stage?.name ?? ""} ${question}`,
    );
    if (
      selectedSkillIds.length !== 1 ||
      !agentProfileId ||
      !this.applies(task, stage, assigneeId)
    ) {
      throw new SkillSelectionUnavailable(russian, scope.skillSelectionScope);
    }
    const skills = await this.candidates(agentProfileId, [...selectedSkillIds]);
    if (skills.length !== 1 || skills[0].id !== selectedSkillIds[0]) {
      throw new SkillSelectionUnavailable(russian, scope.skillSelectionScope);
    }
    return skills;
  }

  async context(input: {
    task: CrmTask;
    stage: TSkillStage;
    agentProfileId: string;
    trigger: TSkillSelectionTrigger;
    question: string;
    turns: ISelectionTurn[];
  }): Promise<ICustomerWorkSkillSelectionContext | undefined> {
    const { task, stage, agentProfileId, trigger, question, turns } = input;
    if (!task.assigneeId || !this.applies(task, stage, task.assigneeId)) {
      return undefined;
    }
    const skills = await this.candidates(agentProfileId);
    if (!skills.length) {
      return undefined;
    }
    const recent = turns.slice(-16);
    return {
      stageId: stage.id,
      publicationId: task.publicationId,
      assigneeId: task.assigneeId,
      assignmentRevision: task.assignmentRevision,
      output: stage.output,
      trigger,
      question,
      messages: recent.map(({ speaker, text, attachments, current }) => ({
        role: "user" as const,
        content: JSON.stringify({
          speaker,
          text: current ? text : text.slice(0, 1000),
          attachments: attachments.slice(0, 6),
          current,
        }),
      })),
      authoredMessages: recent.flatMap(({ speaker, text }) =>
        speaker !== "employee" && text ? [{ text }] : [],
      ),
      candidates: skills.map(({ id, title, slug, description }) => ({
        id,
        title,
        slug,
        description: description.trim().slice(0, 240),
      })),
    };
  }
}
