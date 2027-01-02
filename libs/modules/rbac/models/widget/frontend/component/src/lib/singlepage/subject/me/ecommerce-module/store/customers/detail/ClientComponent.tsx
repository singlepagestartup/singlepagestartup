"use client";

import { StoreDetailSkeleton } from "../../Skeleton";
import { storeMembership } from "../../store-membership";
import { variant as widgetVariant } from "./interface";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IStoreMembership } from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";
import { hasStatus } from "../../../../../../subject-me-crm-module-store-workspace/view-model";
import { storeList } from "../../../../../../subject-me-crm-module-store-workspace/primitives";
import {
  StoreSection,
  type IStoreSectionContentProps,
} from "../../StoreSection";
import { StoreSectionStatus } from "../../StoreSectionStatus";
import { OrderList } from "../../orders/ClientComponent";
import { localizedText } from "../../products/view-model";

interface ICustomerDetailProps {
  subjectId: string;
  customerId: string;
  store: IStoreMembership;
  language: string;
}

function CustomerDetailReader({
  subjectId,
  customerId,
  store,
  language,
}: ICustomerDetailProps) {
  const reading = subjectApi.ecommerceModuleStoreFindByIdCustomerFindById({
    id: subjectId,
    ecommerceModuleStoreId: store.id,
    customerId,
  });
  return (
    <CustomerDetailView
      subjectId={subjectId}
      customerId={customerId}
      store={store}
      language={language}
      reading={reading}
    />
  );
}

interface ICustomerDetailViewProps extends ICustomerDetailProps {
  reading: ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdCustomerFindById
  >;
}

function CustomerDetailView({
  subjectId,
  customerId,
  store,
  language,
  reading,
}: ICustomerDetailViewProps) {
  const ru = language === "ru";
  if (hasStatus(reading.error, 401, 403, 404))
    return (
      <p role="alert">
        {ru
          ? "Клиент недоступен в этом магазине."
          : "Customer unavailable in this store."}
      </p>
    );
  if (reading.isError)
    return (
      <div className={storeList.panel}>
        <p role="alert">
          {ru
            ? "Не удалось загрузить профиль клиента."
            : "Could not load the customer profile."}
        </p>
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => void reading.refetch()}
        >
          {ru ? "Повторить" : "Retry"}
        </Button>
      </div>
    );
  const customer = reading.data;
  if (!customer) return <StoreDetailSkeleton language={language} />;
  const subtitle = localizedText(customer.subtitle, language);
  return (
    <>
      <section
        data-module="rbac"
        data-model="subject"
        data-id={customer.subjectId}
        data-variant={widgetVariant}
        className={storeList.panel}
      >
        <h1 className={storeList.title}>
          {localizedText(customer.title, language) || customer.subjectSlug}
        </h1>
        {customer.profileSlug && (
          <p className="break-all text-sm text-muted-foreground">
            @{customer.profileSlug}
          </p>
        )}
        {subtitle && <p className="break-words text-sm">{subtitle}</p>}
      </section>
      <OrderList
        key={customerId}
        customerId={customerId}
        subjectId={subjectId}
        storeId={store.id}
        storeSlug={store.slug}
        language={language}
        deniedMessage={
          ru
            ? "У вас нет доступа к заказам этого клиента."
            : "You do not have access to this customer's orders."
        }
      />
    </>
  );
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  rbacSubjectId,
  language,
}: IStoreSectionContentProps & { rbacSubjectId: string }) {
  return (
    <StoreSection
      skeleton={<StoreDetailSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      section="customers"
      language={language}
    >
      {(session) =>
        session.access && storeMembership(session.access.store).manager ? (
          <CustomerDetailReader
            store={session.access.store}
            customerId={rbacSubjectId}
            subjectId={session.access.subjectId}
            language={language}
          />
        ) : (
          <StoreSectionStatus
            session={session}
            language={language}
            deniedMessage={
              language === "ru"
                ? "У вас нет доступа к этому профилю клиента."
                : "You do not have access to this customer profile."
            }
          />
        )
      }
    </StoreSection>
  );
}
