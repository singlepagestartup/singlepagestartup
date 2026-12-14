import { Component as RbacAdminV2Overview } from "./rbac";
import { cn, getAdminRoutePath } from "@sps/shared-frontend-client-utils";
import { AdminV2SidebarModuleItem as EcommerceAdminV2SidebarModuleItem } from "@sps/ecommerce/frontend/component";
import { Component as EcommerceAdminV2Overview } from "./ecommerce";
import {
  AdminV2Overview as AgentAdminV2Overview,
  AdminV2SidebarModuleItem as AgentAdminV2SidebarModuleItem,
} from "@sps/agent/frontend/component";
import {
  AdminV2Overview as AnalyticAdminV2Overview,
  AdminV2SidebarModuleItem as AnalyticAdminV2SidebarModuleItem,
} from "@sps/analytic/frontend/component";
import {
  AdminV2Overview as BillingAdminV2Overview,
  AdminV2SidebarModuleItem as BillingAdminV2SidebarModuleItem,
  type IBillingAdminModel,
  type IBillingAdminModelHrefs,
} from "@sps/billing/frontend/component";
import {
  AdminV2Overview as BlogAdminV2Overview,
  AdminV2SidebarModuleItem as BlogAdminV2SidebarModuleItem,
} from "@sps/blog/frontend/component";
import {
  AdminV2Overview as BroadcastAdminV2Overview,
  AdminV2SidebarModuleItem as BroadcastAdminV2SidebarModuleItem,
} from "@sps/broadcast/frontend/component";
import {
  AdminV2Overview as CrmAdminV2Overview,
  AdminV2SidebarModuleItem as CrmAdminV2SidebarModuleItem,
} from "@sps/crm/frontend/component";
import {
  AdminV2Overview as FileStorageAdminV2Overview,
  AdminV2SidebarModuleItem as FileStorageAdminV2SidebarModuleItem,
} from "@sps/file-storage/frontend/component";
import {
  AdminV2Overview as HostModuleAdminV2Overview,
  AdminV2SidebarModuleItem as HostModuleAdminV2SidebarModuleItem,
} from "@sps/host/frontend/component";
import {
  AdminV2Overview as NotificationAdminV2Overview,
  AdminV2SidebarModuleItem as NotificationAdminV2SidebarModuleItem,
} from "@sps/notification/frontend/component";
import {
  AdminV2Overview as KnowledgeAdminV2Overview,
  AdminV2SidebarModuleItem as KnowledgeAdminV2SidebarModuleItem,
} from "@sps/knowledge/frontend/component";
import { AdminV2SidebarModuleItem as RbacAdminV2SidebarModuleItem } from "@sps/rbac/frontend/component";
import { Component as RbacModuleSubject } from "@sps/rbac/models/subject/frontend/component";
import {
  AdminV2Overview as SocialAdminV2Overview,
  AdminV2SidebarModuleItem as SocialAdminV2SidebarModuleItem,
} from "@sps/social/frontend/component";
import {
  AdminV2Overview as StartupAdminV2Overview,
  AdminV2SidebarModuleItem as StartupAdminV2SidebarModuleItem,
} from "@sps/startup/frontend/component";
import {
  AdminV2Overview as WebsiteBuilderAdminV2Overview,
  AdminV2SidebarModuleItem as WebsiteBuilderAdminV2SidebarModuleItem,
} from "@sps/website-builder/frontend/component";
import { SettingsPageComponent } from "./settings-page";
import { IComponentProps } from "./interface";
import { Button } from "@sps/shared-ui-shadcn";
import { Component as PanelComponent } from "@sps/shared-frontend-components/singlepage/admin-v2/panel/Component";
import { CircleHelp, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";

export function Component(props: IComponentProps) {
  const adminPath = getAdminRoutePath(props.url);
  const [, adminModule, adminModel, resourceId, extraSegment] =
    adminPath.split("/");
  const billingHref = `/${props.language}${ADMIN_BASE_PATH}/billing`;
  const billingModelHrefs: IBillingAdminModelHrefs = {
    "payment-intent": `${billingHref}/payment-intent`,
    invoice: `${billingHref}/invoice`,
    currency: `${billingHref}/currency`,
    wallet: `${billingHref}/wallet`,
    transaction: `${billingHref}/transaction`,
    widget: `${billingHref}/widget`,
  };
  const billingModel =
    adminModel && Object.hasOwn(billingModelHrefs, adminModel)
      ? (adminModel as IBillingAdminModel)
      : undefined;
  const walletHref = useCallback(
    (id: string) => `${billingHref}/wallet/${encodeURIComponent(id)}`,
    [billingHref],
  );
  const transactionHref = useCallback(
    (id: string) => `${billingHref}/transaction/${encodeURIComponent(id)}`,
    [billingHref],
  );
  const executionListHref = `/${props.language}${ADMIN_BASE_PATH}/rbac/execution`;
  const executionHref = useCallback(
    (id: string) => `${executionListHref}/${encodeURIComponent(id)}`,
    [executionListHref],
  );
  const storeWalletAssignmentsHref = useCallback(
    (slug: string) =>
      `/${props.language}/ecommerce/stores/${encodeURIComponent(slug)}/settings`,
    [props.language],
  );
  const isBilling = adminModule === "billing";
  const isExecution = adminModule === "rbac" && adminModel === "execution";

  return (
    <section
      data-variant="admin-v2"
      data-testid="admin-v2-body"
      className={cn(
        "h-screen overflow-hidden bg-background text-foreground antialiased",
        props.className,
      )}
    >
      <div className="flex h-screen" data-testid="admin-v2-root">
        <PanelComponent settingsHref={`/${props.language}/admin/settings`}>
          <AgentAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <AnalyticAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <BillingAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            href={billingHref}
            isActive={isBilling}
            model={isBilling ? billingModel : undefined}
            modelHrefs={billingModelHrefs}
          />
          <BlogAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <BroadcastAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <CrmAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <EcommerceAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <FileStorageAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <HostModuleAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <NotificationAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <KnowledgeAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <RbacAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
            executionListHref={executionListHref}
            isExecutionActive={isExecution}
          />
          <SocialAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <StartupAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <WebsiteBuilderAdminV2SidebarModuleItem
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
        </PanelComponent>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-16 items-center border-b border-border bg-card px-6">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              {adminPath === "/crm" && (
                <Button asChild variant="outline">
                  <Link href={`/${props.language}/crm/workspace`}>
                    {props.language === "ru"
                      ? "Рабочее место CRM"
                      : "CRM workspace"}
                  </Link>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="!w-10 rounded-md p-2 transition hover:bg-muted"
                aria-label="Help"
              >
                <CircleHelp className="h-5 w-5" />
              </Button>

              <Button
                asChild
                variant="outline"
                size="icon"
                className="!w-10 rounded-md p-2 transition hover:bg-muted"
              >
                <Link href={"/admin/profile"} aria-label="Account">
                  <UserRound className="h-5 w-5" />
                </Link>
              </Button>
            </div>
          </header>
          {props.url === "/admin/settings" ? (
            <SettingsPageComponent language={props.language} />
          ) : (
            <>
              <EcommerceAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
                billingModuleWalletHref={walletHref}
                storeWalletAssignmentsHref={storeWalletAssignmentsHref}
              />
              <AgentAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <AnalyticAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              {isBilling && (!adminModel || billingModel) && !extraSegment && (
                <BillingAdminV2Overview
                  language={props.language}
                  isServer={props.isServer}
                  model={billingModel}
                  modelHrefs={billingModelHrefs}
                  walletId={billingModel === "wallet" ? resourceId : undefined}
                  transactionId={
                    billingModel === "transaction" ? resourceId : undefined
                  }
                  walletHref={walletHref}
                  transactionHref={transactionHref}
                />
              )}
              <BlogAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
                renderArticlePrivateWidgets={({ articleId, language }) => (
                  <RbacModuleSubject
                    isServer={false}
                    language={language}
                    variant="admin-v2-blog-module-article-private-widgets"
                    blogModuleArticleId={articleId}
                  />
                )}
                renderArticlePrivateFiles={({ articleId, language }) => (
                  <RbacModuleSubject
                    isServer={false}
                    language={language}
                    variant="admin-v2-blog-module-article-private-files"
                    blogModuleArticleId={articleId}
                  />
                )}
              />
              <BroadcastAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <CrmAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <FileStorageAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <HostModuleAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <NotificationAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <KnowledgeAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <RbacAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
                executionListHref={executionListHref}
                executionHref={executionHref}
                billingModuleTransactionHref={transactionHref}
                showExecutions={isExecution && !extraSegment}
                executionId={isExecution ? resourceId : undefined}
              />
              <SocialAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <StartupAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
              />
              <WebsiteBuilderAdminV2Overview
                language={props.language}
                url={props.url}
                isServer={props.isServer}
                protectedWidgets={
                  <RbacModuleSubject
                    variant="admin-v2-protected-widgets"
                    language={props.language}
                    isServer={false}
                  />
                }
              />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
