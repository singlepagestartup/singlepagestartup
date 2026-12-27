"use client";

import type { IModel as IEcommerceModuleStore } from "@sps/ecommerce/models/store/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICrmWorkspaceStore,
  TStoreCatalogDirectoryKind,
  IModel as ISubject,
} from "@sps/rbac/models/subject/sdk/model";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { hasStatus } from "../../../../subject-me-crm-module-store-workspace/view-model";
import { StoreHeader } from "./StoreHeader";
import { StoreSectionStatus } from "./StoreSectionStatus";
import { storeSectionHref, type TStoreSection } from "./paths";

interface IStoreAccess {
  subjectId: string;
  subject: ISubject;
  store: ICrmWorkspaceStore;
}

export interface IStoreSession {
  subjectId?: string;
  access?: IStoreAccess;
  pending?: boolean;
  retry?: () => void;
}

export interface IStoreSectionContentProps {
  widgetId: string;
  ecommerceModuleStore: IEcommerceModuleStore;
  language: string;
}

interface IStoreSectionProps extends IStoreSectionContentProps {
  section: TStoreSection;
  taskAccess?: boolean;
  directory?: TStoreCatalogDirectoryKind;
  canOpen?: (store: ICrmWorkspaceStore) => boolean;
  children?: (session: IStoreSession) => ReactNode;
}

export function StoreProductsRedirect({
  language,
  storeSlug,
}: {
  language: string;
  storeSlug: string;
}) {
  const router = useRouter();
  useEffect(() => {
    router.replace(storeSectionHref(language, storeSlug, "products"));
  }, [router, language, storeSlug]);
  return null;
}

function ResolvedAccess({
  subject,
  storeId,
  storeSlug,
  taskAccess,
  children,
}: {
  subject: ISubject;
  storeId: string;
  storeSlug: string;
  taskAccess: boolean;
  children: (session: IStoreSession) => ReactNode;
}) {
  const stores = subjectApi.crmWorkspace.useStores(
    subject.id,
    storeSlug,
    taskAccess,
  );
  const denied = hasStatus(stores.error, 401, 403);
  const store = denied
    ? undefined
    : stores.data?.find(({ id }) => id === storeId);
  return children({
    subjectId: subject.id,
    access: store ? { subjectId: subject.id, subject, store } : undefined,
    pending: stores.isPending,
    retry: stores.isError && !denied ? () => void stores.refetch() : undefined,
  });
}

export function StoreSection({
  widgetId,
  ecommerceModuleStore,
  language,
  section,
  taskAccess = false,
  directory,
  canOpen,
  children,
}: IStoreSectionProps) {
  function render(session: IStoreSession, resolved = true) {
    let content: ReactNode;
    if (!canOpen || (session.access && canOpen(session.access.store))) {
      content = children?.(session);
    } else if (session.pending || session.retry) {
      content = <StoreSectionStatus session={session} language={language} />;
    } else if (resolved) {
      return (
        <StoreProductsRedirect
          language={language}
          storeSlug={ecommerceModuleStore.slug}
        />
      );
    }
    return (
      <div className="grid min-w-0 gap-5">
        <StoreHeader
          language={language}
          widgetId={widgetId}
          storeId={ecommerceModuleStore.id}
          ecommerceModuleStore={ecommerceModuleStore}
          storeSlug={ecommerceModuleStore.slug}
          section={section}
          directory={directory}
          access={session.access?.store}
        />
        {content}
      </div>
    );
  }

  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      waitForAuthenticationInit={section === "wallets" || Boolean(canOpen)}
      fallback={render({}, false)}
      skeleton={render({ pending: true })}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <ResolvedAccess
            key={`${data.id}:${ecommerceModuleStore.id}`}
            subject={data}
            storeId={ecommerceModuleStore.id}
            storeSlug={ecommerceModuleStore.slug}
            taskAccess={taskAccess}
          >
            {render}
          </ResolvedAccess>
        ) : (
          render({})
        )
      }
    </Subject>
  );
}
