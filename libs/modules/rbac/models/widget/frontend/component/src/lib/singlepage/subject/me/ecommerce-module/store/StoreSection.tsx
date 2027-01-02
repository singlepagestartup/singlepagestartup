"use client";

import { StoreManagementTableSkeleton } from "@sps/shared-frontend-components/singlepage/store-management-table/Skeleton";
import type { IModel as IEcommerceModuleStore } from "@sps/ecommerce/models/store/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IStoreMembership,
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
  store: IStoreMembership;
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
  skeleton?: ReactNode;
  /** A section with its own Subject permissions can load while the navigation resolves. */
  waitForStoreAccess?: boolean;
  taskAccess?: boolean;
  directory?: TStoreCatalogDirectoryKind;
  canOpen?: (store: IStoreMembership) => boolean;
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
  taskAccess,
  children,
}: {
  subject: ISubject;
  storeId: string;
  taskAccess: boolean;
  children: (session: IStoreSession) => ReactNode;
}) {
  const reading = subjectApi.ecommerceModuleStoreFindById({
    id: subject.id,
    ecommerceModuleStoreId: storeId,
    params: { tasks: taskAccess },
  });
  const denied = hasStatus(reading.error, 401, 403);
  const store =
    !denied && reading.data?.id === storeId ? reading.data : undefined;
  return children({
    subjectId: subject.id,
    access: store ? { subjectId: subject.id, subject, store } : undefined,
    pending: reading.isPending,
    retry:
      reading.isError && !denied ? () => void reading.refetch() : undefined,
  });
}

export function StoreSection({
  widgetId,
  ecommerceModuleStore,
  language,
  section,
  skeleton,
  waitForStoreAccess = true,
  taskAccess = false,
  directory,
  canOpen,
  children,
}: IStoreSectionProps) {
  function render(session: IStoreSession, resolved = true) {
    let content: ReactNode;
    if (
      session.pending &&
      (waitForStoreAccess || canOpen || !session.subjectId)
    ) {
      content = skeleton ?? (
        <StoreManagementTableSkeleton language={language} />
      );
    } else if (!canOpen || (session.access && canOpen(session.access.store))) {
      content = children?.(session);
    } else if (session.retry) {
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
          pending={session.pending}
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
      waitForAuthenticationInit
      fallback={render({}, false)}
      skeleton={render({ pending: true })}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <ResolvedAccess
            key={`${data.id}:${ecommerceModuleStore.id}`}
            subject={data}
            storeId={ecommerceModuleStore.id}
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
