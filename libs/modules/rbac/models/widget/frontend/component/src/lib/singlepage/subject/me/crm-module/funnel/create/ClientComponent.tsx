"use client";

import { StoreFormSkeleton } from "../../../ecommerce-module/store/Skeleton";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { useRouter } from "next/navigation";
import {
  funnelEditHref,
  hasStatus,
} from "../../../../../subject-me-crm-module-store-workspace/view-model";
import { Editor } from "../Editor";
import { FunnelError, StoreScope, type IFunnelStoreScope } from "../StoreScope";
import type { IComponentProps } from "./interface";

interface IClientProps extends Pick<
  IComponentProps,
  "ecommerceModuleStoreSlug"
> {
  widgetId: string;
  language: string;
}

interface ICreateFunnelProps extends IFunnelStoreScope {
  language: string;
}

function CreateFunnelReader({
  subjectId,
  store,
  language,
}: ICreateFunnelProps) {
  const options = subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskOptions({
    id: subjectId,
    ecommerceModuleStoreId: store.id,
    params: { view: "editor" },
  });
  return (
    <CreateFunnelView
      subjectId={subjectId}
      store={store}
      language={language}
      options={options}
    />
  );
}

interface ICreateFunnelViewProps extends ICreateFunnelProps {
  options: ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >;
}

function CreateFunnelView({
  subjectId,
  store,
  language,
  options,
}: ICreateFunnelViewProps) {
  const router = useRouter();
  const ru = language === "ru";
  const denied = hasStatus(options.error, 401, 403);

  return (
    <>
      {denied ? (
        <FunnelError
          language={language}
          message={
            ru
              ? "Нет доступа к воронкам этого магазина."
              : "You do not have access to this store's funnels."
          }
        />
      ) : (
        <>
          {options.isPending && <StoreFormSkeleton language={language} />}
          {options.isError && (
            <FunnelError
              language={language}
              message={
                ru
                  ? "Не удалось загрузить настройки воронки."
                  : "Could not load funnel settings."
              }
              retry={() => void options.refetch()}
            />
          )}
          {options.data && (
            <Editor
              subjectId={subjectId}
              storeId={store.id}
              storeSlug={store.slug}
              language={language}
              options={options.data}
              onCreated={(funnel) =>
                router.replace(
                  funnelEditHref(language, store.slug, funnel.slug),
                )
              }
            />
          )}
        </>
      )}
    </>
  );
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStoreSlug,
  language,
}: IClientProps) {
  return (
    <StoreScope
      skeleton={<StoreFormSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStoreSlug={ecommerceModuleStoreSlug}
      language={language}
    >
      {(scope) => (
        <CreateFunnelReader
          subjectId={scope.subjectId}
          store={scope.store}
          language={language}
        />
      )}
    </StoreScope>
  );
}
