import { useState } from "react";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { ListChecks } from "lucide-react";
import {
  Component as CrmModuleWidget,
  type IComponentProps as ICrmProps,
} from "../../../../crm/widget";
import {
  newStage,
  chatMembers,
  type WorkflowTask,
  type Workflow,
} from "../../../../crm/shared/workflows";
import { type IStoreProps } from "../../../../ecommerce/store/shared/store";
import { Component as CrmModuleTask } from "../../../../crm/task";
import { Component as CrmModuleFunnel } from "../../../../crm/funnel";

type BoardOptions = NonNullable<
  Extract<ICrmProps, { variant: "workflow-workspace" }>["store"]
>;
export function StoreTasks(props: IStoreProps) {
  const { data, page, id, en, navigate, update } = props;
  const { crm } = data;
  const [filters, setFilters] = useState<BoardOptions["filters"]>({
    workflow: "",
    assignee: "",
    state: "",
    search: "",
    view: "board",
  });
  const editing = page === "funnelEdit";
  if (page === "funnelCreate" || editing) {
    const draft: Workflow = {
      id: "workflow-" + (crm.workflows.length + 1),
      shopId: data.company.id,
      title: "",
      applicability: "",
      goal: "",
      stages: [newStage("intake")],
    };
    const existing =
      crm.workflows.find((item) => item.id === id) ?? crm.workflows[0];
    return (
      <div className="grid min-w-0 gap-4">
        <CrmModuleWidget
          variant="workflow-editor"
          initialWorkflow={editing && existing ? existing : draft}
          people={crm.people}
          language={en ? "en" : "ru"}
          onCancel={() => navigate("funnels")}
          onSave={(workflow) => {
            update({
              crm: {
                ...crm,
                workflows: [
                  workflow,
                  ...crm.workflows.filter((item) => item.id !== workflow.id),
                ],
              },
            });
            navigate("funnels");
          }}
        />
      </div>
    );
  }
  if (page === "funnels")
    return (
      <CrmModuleFunnel
        data={data}
        en={en}
        navigate={navigate}
        variant="store-list"
      />
    );
  const task =
    crm.tasks.find((row) => row.id === id) ??
    crm.tasks.find((row) => row.id === "CRM-124") ??
    crm.tasks[0];
  const workflow = crm.workflows.find((w) => w.id === task?.workflowId);
  if (page === "taskCreate" || page === "taskEdit")
    return (
      <CrmModuleTask
        variant="store-form"
        data={data}
        en={en}
        navigate={navigate}
        update={update}
        original={page === "taskEdit" ? task : undefined}
        onSaved={(next) => {
          setFilters({
            ...filters,
            workflow: next.workflowId,
            assignee: "",
            state: "",
            search: "",
          });
          navigate("taskDetail", next.id);
        }}
      />
    );
  if (page === "taskDetail") {
    if (!task || !workflow)
      return (
        <WorkspaceNotice
          icon={ListChecks}
          role="alert"
          title={en ? "Task unavailable." : "Задача недоступна."}
          action={{
            label: en ? "Tasks" : "Задачи",
            onClick: () => navigate("tasks"),
          }}
        />
      );
    function patch(changes: Partial<WorkflowTask>) {
      update({
        crm: {
          ...crm,
          tasks: crm.tasks.map((row) =>
            row.id === task.id
              ? {
                  ...task,
                  thread: task.thread && {
                    ...task.thread,
                    sentAt: task.thread.sentAt ?? task.updatedAt,
                  },
                  ...changes,
                  updatedAt: new Date().toISOString(),
                  revision: task.revision + 1,
                }
              : row,
          ),
        },
      });
    }
    return (
      <CrmModuleWidget
        key={task.id}
        variant="task-detail"
        task={task}
        workflow={workflow}
        people={crm.people}
        language={en ? "en" : "ru"}
        onEdit={() => navigate("taskEdit", task.id)}
        onOrder={() => navigate("orderDetail", task.order?.id)}
        onEmployee={(id) => navigate("employeeDetail", id)}
        onRelated={(id) => navigate("taskDetail", id)}
        onMessage={(message) =>
          patch({ messages: [...(task.messages ?? []), message] })
        }
        onAssign={(person) => {
          if (
            task.assignee === person ||
            task.state === "closed" ||
            task.state === "completed" ||
            !chatMembers(task, crm.people).some((p) => p.id === person)
          )
            return;
          const at = new Date().toISOString();
          patch({
            assignee: person,
            assignments: [
              ...task.assignments,
              {
                id: at,
                assignee: person,
                at,
                reason: en ? "Started responding" : "Отвечает в чате",
              },
            ],
          });
        }}
      />
    );
  }
  return (
    <CrmModuleWidget
      variant="workflow-workspace"
      fixture={crm}
      store={{
        filters,
        onFilters: setFilters,
        onTasks: (change) =>
          update({ crm: { ...crm, tasks: change(crm.tasks) } }),
        onOpen: (taskId) => navigate("taskDetail", taskId),
        onCreate: () => navigate("taskCreate"),
      }}
    />
  );
}
