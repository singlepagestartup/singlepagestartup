import { useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import {
  Component as CrmModuleWidget,
  type IComponentProps as ICrmProps,
} from "../../../../crm/widget";
import {
  newStage,
  type WorkflowTask,
  type Workflow,
} from "../../../../crm/shared/workflows";
import { storeOrders, type IStoreProps, type IOrderLine } from "./store";
import { StoreRows } from "./StoreRows";

type BoardOptions = NonNullable<
  Extract<ICrmProps, { variant: "workflow-workspace" }>["store"]
>;
const field = "grid min-w-0 gap-2 text-sm font-medium";

function CreateTask({
  props,
  onOpen,
}: {
  props: IStoreProps;
  onOpen: (task: WorkflowTask, line?: IOrderLine) => void;
}) {
  const { data, en, navigate, role } = props;
  const [source, setSource] = useState("order");
  const [orderId, setOrderId] = useState("");
  const [productId, setProductId] = useState("");
  const [error, setError] = useState("");
  const orders = storeOrders(data.crm);
  const products = data.products.filter(
    (item) => source === "ask" || item.type === "service",
  );
  const product = products.find((item) => item.id === productId);
  return (
    <section className={styles.panel + " grid min-w-0 gap-5"}>
      <h2 className={styles.title}>{en ? "New task" : "Новая задача"}</h2>
      <form
        className="grid min-w-0 gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const participants = form.getAll("participant").map(String);
          const existing =
            source === "order"
              ? orders.find((order) => order.id === orderId.trim())
              : undefined;
          if (source === "order" && !existing) {
            setError(
              en
                ? "Order not found in this store."
                : "В этом магазине заказ не найден.",
            );
            return;
          }
          const workflow =
            data.crm.workflows.find(
              (item) =>
                item.id === existing?.task.workflowId ||
                (source === "ask" && item.id.includes("advice")),
            ) ?? data.crm.workflows[0];
          const stage = workflow?.stages.find((item) => !item.archived);
          if (!workflow || !stage) {
            setError(
              en
                ? "Add a funnel with an active stage first."
                : "Сначала добавьте воронку с активным этапом.",
            );
            return;
          }
          const id = "CRM-" + (data.crm.tasks.length + 130);
          const label = existing?.title ?? product?.title ?? "";
          const now = new Date().toISOString();
          const assignee = participants[0] ?? stage.assignee;
          const sourceTitle =
            source === "ask"
              ? en
                ? "Consultation"
                : "Консультация"
              : en
                ? "Order"
                : "Заказ";
          onOpen(
            {
              id,
              shopId: data.company.id,
              workflowId: workflow.id,
              stageId: stage.id,
              revision: 1,
              label: sourceTitle + " · " + label,
              customer: existing?.task.customer ?? "Alex",
              assignee,
              assignmentCandidateIds: participants.length
                ? participants
                : data.crm.people.map((item) => item.id),
              state: "active",
              updatedAt: now,
              history: [
                {
                  id: id + "-new",
                  stageId: stage.id,
                  actor: "Alex",
                  at: now,
                  reason: en ? "Task created." : "Задача создана.",
                },
              ],
              assignments: [],
              costs: [],
              order:
                existing?.task.order ??
                (source === "add"
                  ? {
                      id: "ЗК-" + (520 + orders.length),
                      title: label,
                      state: en ? "Draft" : "Черновик",
                    }
                  : undefined),
            },
            source === "add" && product
              ? { id: product.id, price: product.price }
              : undefined,
          );
        }}
      >
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className={field}>
            {en ? "Task source" : "Основание задачи"}
            <select
              className={styles.field}
              value={source}
              onChange={(event) => {
                setSource(event.currentTarget.value);
                setProductId("");
                setError("");
              }}
            >
              <option value="order">
                {en ? "Existing order" : "Существующий заказ"}
              </option>
              <option value="ask">
                {en
                  ? "Consultation under my name"
                  : "Консультация от своего имени"}
              </option>
              <option value="add">
                {en
                  ? "Service order under my name"
                  : "Заказ услуги от своего имени"}
              </option>
            </select>
          </label>
          {source === "order" ? (
            <label className={field}>
              {en ? "Order ID" : "ID заказа"}
              <input
                className={styles.field}
                list="store-order-options"
                value={orderId}
                onChange={(event) => {
                  setOrderId(event.currentTarget.value);
                  setError("");
                }}
                placeholder={orders[0]?.id}
              />
              <datalist id="store-order-options">
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.title}
                  </option>
                ))}
              </datalist>
            </label>
          ) : (
            <label className={field}>
              {en ? "Product or service" : "Товар или услуга"}
              <select
                className={styles.field}
                value={productId}
                onChange={(event) => setProductId(event.currentTarget.value)}
              >
                <option value="">
                  {products.length
                    ? en
                      ? "Choose an offer"
                      : "Выберите предложение"
                    : en
                      ? "No offers available"
                      : "Нет доступных предложений"}
                </option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {role !== "employee" && (
          <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold">
              {en ? "Task chat participants" : "Участники чата задачи"}
            </legend>
            {data.crm.people.map((person) => (
              <label
                key={person.id}
                className="flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-border p-3 text-sm [overflow-wrap:anywhere] has-checked:bg-muted"
              >
                <input
                  type="checkbox"
                  name="participant"
                  value={person.id}
                  className="size-5 shrink-0 rounded-md accent-primary"
                />
                {person.name}
              </label>
            ))}
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button
            className={styles.secondary}
            type="button"
            onClick={() => navigate("tasks")}
          >
            {en ? "Cancel" : "Отмена"}
          </button>
          <button
            className={styles.primary}
            type="submit"
            disabled={source === "order" ? !orderId.trim() : !product}
          >
            {en ? "Save task" : "Сохранить задачу"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function StoreTasks(props: IStoreProps) {
  const { data, page, id, en, navigate, role, update } = props;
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
        <button
          className={styles.plain}
          type="button"
          onClick={() => navigate("funnels")}
        >
          <ArrowLeft aria-hidden />
          {en ? "Funnels" : "Воронки"}
        </button>
        <CrmModuleWidget
          variant="workflow-editor"
          initialWorkflow={editing && existing ? existing : draft}
          people={crm.people}
          language={en ? "en" : "ru"}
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
      <StoreRows
        en={en}
        record={{ module: "crm", model: "funnel" }}
        title={en ? "Funnels" : "Воронки"}
        label={en ? "Funnel" : "Воронка"}
        valueLabel={en ? "Stages" : "Этапы"}
        empty={en ? "No funnels yet." : "У магазина пока нет воронок."}
        rows={crm.workflows.map((workflow) => ({
          id: workflow.id,
          title: workflow.title,
          hint: workflow.goal,
          value: workflow.stages.filter((stage) => !stage.archived).length,
          open: () => {
            if (role === "owner") navigate("funnelEdit", workflow.id);
            else {
              setFilters({ ...filters, workflow: workflow.id });
              navigate("tasks");
            }
          },
        }))}
        action={
          role === "owner" && (
            <button
              type="button"
              className={styles.primary}
              onClick={() => navigate("funnelCreate")}
            >
              <Plus aria-hidden />
              {en ? "New funnel" : "Новая воронка"}
            </button>
          )
        }
      />
    );
  if (page === "taskCreate")
    return (
      <CreateTask
        props={props}
        onOpen={(task, line) => {
          update({
            crm: { ...crm, tasks: [task, ...crm.tasks] },
            orderLines:
              line && task.order
                ? { ...data.orderLines, [task.order.id]: line }
                : data.orderLines,
          });
          setFilters({
            workflow: task.workflowId,
            assignee: "",
            state: "",
            search: "",
            view: filters.view,
          });
          navigate("taskDetail", task.id);
        }}
      />
    );
  if (page === "taskDetail") {
    const task =
      crm.tasks.find((item) => item.id === id) ??
      crm.tasks.find((item) => item.id === "CRM-124") ??
      crm.tasks[0];
    const workflow = crm.workflows.find((item) => item.id === task?.workflowId);
    return (
      <div
        className="grid min-w-0 gap-4"
        onClickCapture={(event) => {
          const node = event.target;
          const link = node instanceof Element ? node.closest("a") : null;
          if (!link || !link.pathname.includes("/employees/")) return;
          event.preventDefault();
          navigate(
            "employeeDetail",
            decodeURIComponent(link.pathname.split("/").pop() ?? ""),
          );
        }}
      >
        <button
          type="button"
          className={styles.plain}
          onClick={() => navigate("tasks")}
        >
          <ArrowLeft aria-hidden />
          {en ? "Back to tasks" : "К задачам"}
        </button>
        {task && workflow ? (
          <CrmModuleWidget
            variant="task-detail"
            task={
              role === "owner" || role === "finance"
                ? task
                : { ...task, costs: [] }
            }
            workflow={workflow}
            people={crm.people}
            onAssign={
              role === "employee"
                ? undefined
                : (person) => {
                    const at = new Date().toISOString();
                    update({
                      crm: {
                        ...crm,
                        tasks: crm.tasks.map((item) =>
                          item.id === task.id
                            ? {
                                ...task,
                                assignee: person,
                                revision: task.revision + 1,
                                updatedAt: at,
                                assignments: [
                                  ...task.assignments,
                                  {
                                    id: at,
                                    assignee: person,
                                    at,
                                    reason: en
                                      ? "Assigned by manager"
                                      : "Назначен менеджером",
                                  },
                                ],
                              }
                            : item,
                        ),
                      },
                    });
                  }
            }
          />
        ) : (
          <p role="alert">{en ? "Task unavailable." : "Задача недоступна."}</p>
        )}
      </div>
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
