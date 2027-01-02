"use client";

import { StoreDetailSkeleton } from "../../Skeleton";
import { storeMembership } from "../../store-membership";
import { variant as widgetVariant } from "./interface";
import { WalletPayments } from "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/me/ecommerce-module/order/WalletPayments";
import { OrderContents } from "./OrderContents";
import { OrderStatusBadge } from "@sps/ecommerce/models/order/frontend/component/src/lib/singlepage/store-list-row/OrderStatusBadge";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IStoreMembership } from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TaskForStore } from "../../../../crm-module/task/detail/ClientComponent";
import { hasStatus } from "../../../../../../subject-me-crm-module-store-workspace/view-model";
import { storeList } from "../../../../../../subject-me-crm-module-store-workspace/primitives";
import {
  StoreSection,
  type IStoreSectionContentProps,
} from "../../StoreSection";
import { StoreSectionStatus } from "../../StoreSectionStatus";
import { storeCustomerHref } from "../../paths";
import { localizedText } from "../../products/view-model";

interface IOrderProps {
  store: IStoreMembership;
  orderId: string;
  subjectId: string;
  language: string;
}

function OrderDetailReader({
  store,
  orderId,
  subjectId,
  language,
}: IOrderProps) {
  const reading = subjectApi.ecommerceModuleStoreFindByIdOrderFindById({
    id: subjectId,
    ecommerceModuleStoreId: store.id,
    ecommerceModuleOrderId: orderId,
  });
  return (
    <OrderDetailView
      store={store}
      orderId={orderId}
      subjectId={subjectId}
      language={language}
      reading={reading}
    />
  );
}

interface IOrderDetailViewProps extends IOrderProps {
  reading: ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdOrderFindById
  >;
}

function OrderDetailView({
  store,
  orderId,
  subjectId,
  language,
  reading,
}: IOrderDetailViewProps) {
  const ru = language === "ru";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedTaskId = params?.get("task");
  function selectTask(taskId: string) {
    const next = new URLSearchParams(params?.toString());
    next.set("task", taskId);
    next.delete("thread");
    router.replace(`${pathname}?${next}`, { scroll: false });
  }
  const order = reading.data;
  if (hasStatus(reading.error, 401, 403, 404)) {
    return (
      <p role="alert">
        {ru
          ? "Заказ недоступен в этом магазине."
          : "This order is unavailable in this store."}
      </p>
    );
  }
  if (!order) {
    if (reading.isError)
      return (
        <div className={storeList.panel}>
          <p role="alert">
            {ru ? "Не удалось загрузить заказ." : "Could not load the order."}
          </p>
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={() => void reading.refetch()}
          >
            {ru ? "Повторить" : "Retry"}
          </Button>
        </div>
      );
    return <StoreDetailSkeleton language={language} />;
  }
  const selected =
    order.tasks.find((task) => task.id === selectedTaskId) ?? order.tasks[0];
  return (
    <>
      <section
        data-module="ecommerce"
        data-model="order"
        data-id={order.id}
        data-variant={widgetVariant}
        className={storeList.panel}
        id={`crm-order-${order.id}`}
        aria-labelledby="store-order-title"
      >
        <header className={storeList.heading}>
          <h1 id="store-order-title" className={`${storeList.title} break-all`}>
            {ru ? "Заказ" : "Order"} {order.id}
          </h1>
          <OrderStatusBadge status={order.status} language={language} />
        </header>
        <dl className="grid gap-5 border-t border-border pt-4 text-sm sm:grid-cols-2">
          <div className="grid content-start gap-1">
            <dt className="text-muted-foreground">
              {ru ? "Дата заказа" : "Order date"}
            </dt>
            <dd>
              <time dateTime={order.createdAt}>
                {new Intl.DateTimeFormat(language, {
                  dateStyle: "long",
                  timeZone: "UTC",
                }).format(new Date(order.createdAt))}
              </time>
            </dd>
          </div>
          <div className="grid content-start gap-1">
            <dt className="text-muted-foreground">
              {ru ? "Клиент" : "Customer"}
            </dt>
            {order.customers.length ? (
              order.customers.map((customer) => (
                <dd
                  data-module="rbac"
                  data-model="subject"
                  data-id={customer.subjectId}
                  data-variant={widgetVariant}
                  key={customer.subjectId}
                  className="grid gap-0.5 break-words"
                >
                  <Link
                    href={storeCustomerHref(
                      language,
                      store.slug,
                      customer.subjectId,
                    )}
                    className="w-fit font-semibold underline underline-offset-4 hover:text-muted-foreground"
                  >
                    {localizedText(customer.profile?.title ?? null, language) ||
                      customer.name}
                  </Link>
                  {customer.profile && (
                    <span className="text-muted-foreground">
                      @{customer.profile.slug}
                    </span>
                  )}
                  {localizedText(customer.profile?.subtitle ?? null, language)}
                </dd>
              ))
            ) : (
              <dd>{ru ? "Клиент не указан." : "No customer linked."}</dd>
            )}
          </div>
        </dl>
        <OrderContents
          subjectId={subjectId}
          orderId={order.id}
          storeId={store.id}
          order={order}
          language={language}
          storeSlug={store.slug}
        />
      </section>
      {storeMembership(store).finance && (
        <WalletPayments
          subjectId={subjectId}
          orderId={orderId}
          storeId={store.id}
          language={language}
        />
      )}
      <section className={storeList.panel} aria-labelledby="order-tasks-title">
        <div className={storeList.heading}>
          <h2 id="order-tasks-title" className="text-xl font-semibold">
            {ru ? "Задачи заказа" : "Order tasks"}
          </h2>
          {order.tasks.length > 1 && selected && (
            <Select value={selected.id} onValueChange={selectTask}>
              <SelectTrigger
                aria-label={ru ? "Выбрать задачу" : "Select a task"}
                className="w-full sm:w-auto"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {order.tasks.map((task) => (
                  <SelectItem key={task.id} value={task.id}>
                    {task.label} · {task.id.slice(0, 8)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {selected ? (
          <div
            data-module="crm"
            data-model="task"
            data-id={selected.id}
            data-variant={widgetVariant}
            id={`crm-task-${selected.id}`}
            className="min-w-0"
          >
            <TaskForStore
              key={selected.id}
              taskId={selected.id}
              orderId={order.id}
              subjectId={subjectId}
              store={store}
              language={language}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {ru
              ? "К заказу пока не привязаны задачи."
              : "No tasks are linked to this order yet."}
          </p>
        )}
      </section>
    </>
  );
}
export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  ecommerceModuleOrderId,
  language,
}: IStoreSectionContentProps & { ecommerceModuleOrderId: string }) {
  return (
    <StoreSection
      skeleton={<StoreDetailSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="orders"
    >
      {(session) =>
        session.access && storeMembership(session.access.store).manager ? (
          <OrderDetailReader
            key={`${session.access.subjectId}:${ecommerceModuleStore.id}:${ecommerceModuleOrderId}`}
            store={session.access.store}
            orderId={ecommerceModuleOrderId}
            subjectId={session.access.subjectId}
            language={language}
          />
        ) : (
          <StoreSectionStatus
            session={session}
            language={language}
            deniedMessage={
              language === "ru"
                ? "У вас нет доступа к заказам этого магазина."
                : "You do not have access to this store's orders."
            }
          />
        )
      }
    </StoreSection>
  );
}
