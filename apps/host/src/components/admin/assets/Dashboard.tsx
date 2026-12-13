"use client";

import { lazy, Suspense, useCallback, useState } from "react";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import type { IComponentPropsExtended } from "../interface";
import { Button as ShadcnButton } from "@sps/shared-ui-shadcn";

const Agent = lazy(() =>
  import("@sps/agent/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Host = lazy(() =>
  import("@sps/host/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const WebsiteBuilder = lazy(() =>
  import("@sps/website-builder/frontend/component").then(
    ({ AdminComponent }) => ({
      default: AdminComponent,
    }),
  ),
);

const Billing = lazy(() =>
  import("@sps/billing/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Broadcast = lazy(() =>
  import("@sps/broadcast/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Crm = lazy(() =>
  import("@sps/crm/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Ecommerce = lazy(() =>
  import("@sps/ecommerce/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Blog = lazy(() =>
  import("@sps/blog/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const FileStorage = lazy(() =>
  import("@sps/file-storage/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Notification = lazy(() =>
  import("@sps/notification/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Rbac = lazy(() =>
  import("@sps/rbac/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Analytic = lazy(() =>
  import("@sps/analytic/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Startup = lazy(() =>
  import("@sps/startup/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

const Social = lazy(() =>
  import("@sps/social/frontend/component").then(({ AdminComponent }) => ({
    default: AdminComponent,
  })),
);

export function Component(props: IComponentPropsExtended) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [widget, setWidget] = useState<string>("host");

  const adminHref = `/${props.language}${ADMIN_BASE_PATH}`;
  const walletHref = useCallback(
    (id: string) => `${adminHref}/billing/wallet/${encodeURIComponent(id)}`,
    [adminHref],
  );
  const transactionHref = useCallback(
    (id: string) =>
      `${adminHref}/billing/transaction/${encodeURIComponent(id)}`,
    [adminHref],
  );
  const executionHref = useCallback(
    (id: string) => `${adminHref}/rbac/execution/${encodeURIComponent(id)}`,
    [adminHref],
  );

  const storeWalletAssignmentsHref = useCallback(
    (slug: string) =>
      `/${props.language}/ecommerce/stores/${encodeURIComponent(slug)}/settings`,
    [props.language],
  );

  return (
    <>
      <ShadcnButton
        variant="primary"
        className="w-fit fixed bottom-3 right-3 z-20"
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        Admin
      </ShadcnButton>
      {isOpen ? (
        <section data-variant="admin" className="w-full py-2 lg:py-10 bg-input">
          <div className="w-full mx-auto max-w-7xl px-2">
            <div className="p-5">
              <div className="flex flex-col lg:flex-row lg:gap-3 w-full lg:w-fit rounded-t-xl lg:rounded-t-none overflow-hidden">
                <Button
                  title="host"
                  onClick={() => {
                    setWidget("host");
                  }}
                  active={widget === "host"}
                />
                <Button
                  title="broradcast"
                  onClick={() => {
                    setWidget("sps-broradcast");
                  }}
                  active={widget === "sps-broradcast"}
                />
                <Button
                  title="website-builder"
                  onClick={() => {
                    setWidget("website-builder");
                  }}
                  active={widget === "website-builder"}
                />
                <Button
                  title="file-storage"
                  onClick={() => {
                    setWidget("file-storage");
                  }}
                  active={widget === "file-storage"}
                />
                <Button
                  title="rbac"
                  onClick={() => {
                    setWidget("rbac");
                  }}
                  active={widget === "rbac"}
                />
                <Button
                  title="notification"
                  onClick={() => {
                    setWidget("notification");
                  }}
                  active={widget === "notification"}
                />
                <Button
                  title="billing"
                  onClick={() => {
                    setWidget("billing");
                  }}
                  active={widget === "billing"}
                />
                <Button
                  title="startup"
                  onClick={() => {
                    setWidget("startup");
                  }}
                  active={widget === "startup"}
                />
                <Button
                  title="crm"
                  onClick={() => {
                    setWidget("crm");
                  }}
                  active={widget === "crm"}
                />
                <Button
                  title="ecommerce"
                  onClick={() => {
                    setWidget("ecommerce");
                  }}
                  active={widget === "ecommerce"}
                />
                <Button
                  title="blog"
                  onClick={() => {
                    setWidget("blog");
                  }}
                  active={widget === "blog"}
                />
                <Button
                  title="agent"
                  onClick={() => {
                    setWidget("agent");
                  }}
                  active={widget === "agent"}
                />
                <Button
                  title="analytic"
                  onClick={() => {
                    setWidget("analytic");
                  }}
                  active={widget === "analytic"}
                />
                <Button
                  title="social"
                  onClick={() => {
                    setWidget("social");
                  }}
                  active={widget === "social"}
                />
              </div>
              <div className="bg-white rounded-b-lg">
                <Suspense fallback={null}>
                  {widget === "host" ? (
                    <Host {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "sps-broradcast" ? (
                    <Broadcast {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "website-builder" ? (
                    <WebsiteBuilder
                      {...props}
                      isServer={false}
                      variant="default"
                    />
                  ) : null}
                  {widget === "file-storage" ? (
                    <FileStorage
                      {...props}
                      isServer={false}
                      variant="default"
                    />
                  ) : null}
                  {widget === "startup" ? (
                    <Startup {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "blog" ? (
                    <Blog {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "rbac" ? (
                    <Rbac
                      {...props}
                      isServer={false}
                      variant="default"
                      executionHref={executionHref}
                    />
                  ) : null}
                  {widget === "notification" ? (
                    <Notification
                      {...props}
                      isServer={false}
                      variant="default"
                    />
                  ) : null}
                  {widget === "billing" ? (
                    <Billing
                      {...props}
                      isServer={false}
                      variant="default"
                      walletHref={walletHref}
                      transactionHref={transactionHref}
                    />
                  ) : null}
                  {widget === "crm" ? (
                    <Crm {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "ecommerce" ? (
                    <Ecommerce {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "agent" ? (
                    <Agent {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "analytic" ? (
                    <Analytic {...props} isServer={false} variant="default" />
                  ) : null}
                  {widget === "social" ? (
                    <Social {...props} isServer={false} variant="default" />
                  ) : null}
                </Suspense>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

function Button(props: {
  title: string;
  onClick: () => void;
  active: boolean;
}) {
  return (
    <button
      onClick={() => {
        props.onClick();
      }}
      data-active={props.active}
      className="w-full lg:w-fit bg-white lg:rounded-t-md overflow-hidden font-bold text-xl whitespace-nowrap leading-none -tracking-[.08em] group"
    >
      <p className="group-data-[active=true]:text-primary group-data-[active=false]:text-input group-hover:opacity-100 transition duration-300">
        {props.title}
      </p>
    </button>
  );
}
