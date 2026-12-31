import { useState } from "react";
import { ArrowLeft, Plus, UserRound } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { StoreRows } from "./StoreRows";
import { StoreOrderRows, StoreOrderStatus } from "./StoreOrderRows";
import { variant } from "./interface";
import { storeOrders, price, type IStoreProps } from "./store";

function AddEmployee({ data, update, en, navigate }: IStoreProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className={styles.panel + " grid min-w-0 max-w-2xl gap-5"}
      onSubmit={(event) => {
        event.preventDefault();
        const title = name.trim();
        if (!title) return;
        if (
          data.crm.people.some(
            (person) => person.name.toLowerCase() === title.toLowerCase(),
          )
        ) {
          setError(
            en
              ? "This employee already exists."
              : "Сотрудник с таким именем уже есть.",
          );
          return;
        }
        const id = "employee-" + (data.crm.people.length + 1);
        update({
          crm: {
            ...data.crm,
            people: [
              ...data.crm.people,
              {
                id,
                name: title,
                initials: title
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((item) => item[0])
                  .join("")
                  .toUpperCase(),
                kind: "agent",
              },
            ],
          },
        });
        navigate("employeeDetail", id);
      }}
    >
      <h2 className={styles.title}>
        {en ? "New employee" : "Новый сотрудник"}
      </h2>
      <label className="grid min-w-0 gap-2 text-sm font-medium">
        {en ? "Employee name" : "Имя сотрудника"}
        <input
          required
          maxLength={120}
          className={styles.field}
          value={name}
          onChange={(event) => {
            setName(event.currentTarget.value);
            setError("");
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className={styles.secondary}
          onClick={() => navigate("employees")}
        >
          {en ? "Cancel" : "Отмена"}
        </button>
        <button
          type="submit"
          className={styles.primary}
          disabled={!name.trim()}
        >
          {en ? "Create employee" : "Создать сотрудника"}
        </button>
      </div>
    </form>
  );
}

function Order({ data, id, en, navigate, role }: IStoreProps) {
  const orders = storeOrders(data.crm);
  const order = orders.find((item) => item.id === id) ?? orders[0];
  if (!order)
    return <p role="alert">{en ? "Order not found." : "Заказ не найден."}</p>;
  const tasks = data.crm.tasks.filter((item) => item.order?.id === order.id);
  const product = data.orderLines[order.id];
  return (
    <div className="grid min-w-0 gap-5">
      <button
        type="button"
        className={styles.plain}
        onClick={() => navigate("orders")}
      >
        <ArrowLeft aria-hidden />
        {en ? "Orders" : "Заказы"}
      </button>
      <section
        className={
          styles.panel + " grid min-w-0 gap-5 [overflow-wrap:anywhere]"
        }
        data-module="ecommerce"
        data-model="order"
        data-id={order.id}
        data-variant={variant}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={styles.title}>
            {en ? "Order" : "Заказ"} №{order.id}
          </h2>
          <StoreOrderStatus state={order.state} en={en} />
        </div>
        <dl className="grid min-w-0 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">
              {en ? "Order date" : "Дата заказа"}
            </dt>
            <dd className="mt-1 font-medium">
              {new Date(
                order.task.history[0]?.at ?? order.task.updatedAt,
              ).toLocaleDateString(en ? "en-GB" : "ru-RU", {
                timeZone: "UTC",
                dateStyle: "medium",
              })}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {en ? "Customer" : "Клиент"}
            </dt>
            <dd className="mt-1">
              <button
                type="button"
                className={styles.plain}
                onClick={() => navigate("customerDetail", order.task.customer)}
              >
                {order.task.customer}
              </button>
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4 text-sm">
          {product ? (
            <button
              type="button"
              className={styles.plain}
              onClick={() => navigate("productDetail", product.id)}
            >
              {order.title}
            </button>
          ) : (
            <p>{order.title}</p>
          )}
          <span className="font-semibold tabular-nums">
            {product ? price(product.price) : "—"}
          </span>
        </div>
      </section>
      {(role === "owner" || role === "finance") && (
        <section className={styles.panel}>
          <h3 className="font-semibold">
            {en ? "Wallet payments" : "Платежи со счёта"}
          </h3>
          <p className={styles.description}>
            {en
              ? "No payments for this order yet."
              : "Платежей по заказу пока нет."}
          </p>
        </section>
      )}
      <StoreRows
        en={en}
        record={{ module: "crm", model: "task" }}
        title={en ? "Order tasks" : "Задачи заказа"}
        label={en ? "Task" : "Задача"}
        empty={en ? "No tasks." : "Задач пока нет."}
        rows={tasks.map((task) => ({
          id: task.id,
          title: task.label,
          hint: task.id,
          open: () => navigate("taskDetail", task.id),
        }))}
      />
    </div>
  );
}

export function StorePeopleAndOrders(props: IStoreProps) {
  const { data, page, id, en, navigate, role } = props;
  const orders = storeOrders(data.crm);
  const customers = [...new Set(orders.map((order) => order.task.customer))];
  const customer = id ?? customers[0];
  if (page === "employeeCreate") return <AddEmployee {...props} />;
  if (page === "orderDetail") return <Order {...props} />;
  if (page === "customers")
    return (
      <StoreRows
        en={en}
        title={en ? "Customers" : "Клиенты"}
        label={en ? "Customer" : "Клиент"}
        valueLabel={en ? "Orders" : "Заказы"}
        placeholder={
          en ? "Name or profile slug" : "Поиск по имени или адресу профиля"
        }
        empty={en ? "No customers yet." : "В магазине пока нет клиентов."}
        rows={customers.map((name) => ({
          id: name,
          title: name,
          value: orders.filter((order) => order.task.customer === name).length,
          open: () => navigate("customerDetail", name),
        }))}
      />
    );
  if (page === "orders" || page === "customerDetail") {
    const profile = page === "customerDetail";
    return (
      <div className="grid min-w-0 gap-5">
        {profile && (
          <div className={styles.panel + " grid gap-3"}>
            <button
              className={styles.plain}
              onClick={() => navigate("customers")}
              type="button"
            >
              <ArrowLeft aria-hidden />
              {en ? "Customers" : "Клиенты"}
            </button>
            <h2 className={styles.title}>{customer}</h2>
          </div>
        )}
        <StoreOrderRows
          en={en}
          data={data}
          navigate={navigate}
          customer={profile ? customer : undefined}
        />
      </div>
    );
  }
  const employees = en ? "Employees" : "Сотрудники";
  const profileType = (kind: string) =>
    kind === "agent"
      ? en
        ? "AI employee"
        : "ИИ-сотрудник"
      : en
        ? "Person"
        : "Человек";
  if (page === "employeeDetail") {
    const person =
      data.crm.people.find((person) => person.id === id) ?? data.crm.people[0];
    if (!person)
      return (
        <p role="alert">
          {en ? "Employee not found." : "Сотрудник не найден."}
        </p>
      );
    const tasks = data.crm.tasks.filter((task) => task.assignee === person.id);
    return (
      <div className="grid min-w-0 gap-5">
        <section
          className={styles.panel + " grid gap-4"}
          data-module="rbac"
          data-model="subject"
          data-variant={variant}
          data-id={person.id}
        >
          <button
            type="button"
            className={styles.plain}
            onClick={() => navigate("employees")}
          >
            <ArrowLeft aria-hidden />
            {employees}
          </button>
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted font-medium text-muted-foreground">
              {person.initials}
            </span>
            <div className="grid min-w-0 gap-1">
              <h2 className={styles.title + " [overflow-wrap:anywhere]"}>
                {person.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {profileType(person.kind)}
              </p>
            </div>
          </div>
        </section>
        <StoreRows
          en={en}
          record={{ module: "crm", model: "task" }}
          title={en ? "Employee tasks" : "Задачи сотрудника"}
          label={en ? "Task" : "Задача"}
          valueLabel={en ? "Customer" : "Клиент"}
          empty={en ? "No tasks assigned." : "У сотрудника пока нет задач."}
          rows={tasks.map((task) => ({
            id: task.id,
            title: task.label,
            hint: task.id,
            value: task.customer,
            open: () => navigate("taskDetail", task.id),
          }))}
        />
      </div>
    );
  }
  return (
    <StoreRows
      en={en}
      record={{ module: "rbac", model: "subject" }}
      title={employees}
      label={en ? "Employee" : "Сотрудник"}
      valueLabel={en ? "Profile variant" : "Вариант профиля"}
      placeholder={en ? "Name or profile slug" : "Имя или адрес профиля"}
      empty={en ? "No employees yet." : "Сотрудников пока нет."}
      action={
        role === "owner" && (
          <button
            type="button"
            className={styles.primary}
            onClick={() => navigate("employeeCreate")}
          >
            <Plus aria-hidden />
            {en ? "Add employee" : "Добавить сотрудника"}
          </button>
        )
      }
      rows={data.crm.people.map((person) => ({
        id: person.id,
        icon: <UserRound aria-hidden size={18} />,
        title: person.name,
        hint: "@" + person.id,
        value: profileType(person.kind),
        open: () => navigate("employeeDetail", person.id),
      }))}
    />
  );
}
