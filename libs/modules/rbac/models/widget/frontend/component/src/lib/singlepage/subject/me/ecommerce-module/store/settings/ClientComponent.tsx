"use client";

import { StoreFormSkeleton } from "../Skeleton";
import { storeMembership } from "../store-membership";
import { StoreSection, type IStoreSectionContentProps } from "../StoreSection";
import { StoreSectionStatus } from "../StoreSectionStatus";
import { StoreSettingsForm } from "./StoreSettingsForm";
import {
  settingsFormStyles,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import { StorePaymentSettings } from "../wallets/StorePaymentSettings";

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
      section="settings"
    >
      {(session) =>
        session.access && storeMembership(session.access.store).owner ? (
          <Tabs
            defaultValue="general"
            className="min-w-0"
            key={session.access.subjectId + ":" + ecommerceModuleStore.id}
          >
            <TabsList
              aria-label={ru ? "Настройки компании" : "Company settings"}
              className="h-auto max-w-full flex-wrap justify-start"
            >
              <TabsTrigger value="general">
                {ru ? "Основные" : "General"}
              </TabsTrigger>
              <TabsTrigger value="work">
                {ru ? "Оплата работ" : "Work payments"}
              </TabsTrigger>
              <TabsTrigger value="bank">
                {ru ? "Банковские услуги" : "Banking services"}
              </TabsTrigger>
            </TabsList>
            <TabsContent
              forceMount
              value="general"
              className="mt-4 min-w-0 data-[state=inactive]:hidden"
            >
              <StoreSettingsForm
                subjectId={session.access.subjectId}
                ecommerceModuleStore={ecommerceModuleStore}
                language={language}
              />
            </TabsContent>
            <TabsContent value="work" className="mt-4 min-w-0">
              <StorePaymentSettings
                subjectId={session.access.subjectId}
                storeId={ecommerceModuleStore.id}
                language={language}
                banking={false}
              />
            </TabsContent>
            <TabsContent value="bank" className="mt-4 min-w-0">
              <StorePaymentSettings
                subjectId={session.access.subjectId}
                storeId={ecommerceModuleStore.id}
                language={language}
                banking
              />
            </TabsContent>
          </Tabs>
        ) : (
          <div className={settingsFormStyles.panel}>
            <StoreSectionStatus
              language={language}
              session={session}
              deniedMessage={
                language === "ru"
                  ? "Для редактирования магазина нужны права на управление каталогом."
                  : "You need catalog management access to edit this store."
              }
            />
          </div>
        )
      }
    </StoreSection>
  );
}
