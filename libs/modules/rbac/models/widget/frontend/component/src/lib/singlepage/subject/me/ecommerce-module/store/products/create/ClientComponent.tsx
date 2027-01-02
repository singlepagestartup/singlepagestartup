"use client";

import { StoreFormSkeleton } from "../../Skeleton";
import { storeMembership } from "../../store-membership";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import {
  StoreSection,
  type IStoreSectionContentProps,
} from "../../StoreSection";
import { StoreSectionStatus } from "../../StoreSectionStatus";
import { ProductForm } from "./ProductForm";

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  language,
}: IStoreSectionContentProps) {
  const ru = language === "ru";
  return (
    <StoreSection
      skeleton={<StoreFormSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="products"
    >
      {(session) => (
        <section className={`${settingsFormStyles.panel} grid w-full gap-6`}>
          <h1 className={settingsFormStyles.title}>
            {ru ? "Новый товар" : "New product"}
          </h1>
          {session.access && storeMembership(session.access.store).owner ? (
            <ProductForm
              key={`${ecommerceModuleStore.id}:${session.access.subjectId}`}
              ecommerceModuleStore={ecommerceModuleStore}
              language={language}
              subject={session.access.subject}
            />
          ) : (
            <StoreSectionStatus
              language={language}
              session={session}
              deniedMessage={
                ru
                  ? "У вас нет права добавлять товары."
                  : "You do not have permission to add products."
              }
            />
          )}
        </section>
      )}
    </StoreSection>
  );
}
