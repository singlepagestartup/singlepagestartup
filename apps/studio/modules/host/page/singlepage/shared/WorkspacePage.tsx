"use client";
import { useState, type ReactNode } from "react";
import { Component as Layout } from "../../../layout";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import { AccountProvider } from "../../../../rbac/subject/singlepage/me/account/Account";
import type { RbacStudioAuthUser } from "../../../../rbac/shared";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { hostPages, storyHref } from "../framework/routes";
import { workspaceLinks, resolveFrameworkLink } from "../framework/navigation";

interface IWorkspacePageProps {
  variant: string;
  path: string;
  title: string;
  language?: "ru" | "en";
  state?: "ready" | "loading" | "error";
  children: ReactNode;
  cartButton?: ReactNode;
  cartDrawer?: ReactNode;
  signedIn?: boolean;
  onSignOut?: () => void;
}

export function WorkspacePage({
  variant,
  path,
  title,
  language = "ru",
  state = "ready",
  children,
  cartButton,
  cartDrawer,
  signedIn = true,
  onSignOut,
}: IWorkspacePageProps) {
  const [user, setUser] = useState<RbacStudioAuthUser>({
    name: studioAccount.profile.title,
    avatar: studioAccount.profile.avatar,
    email: studioAccount.email,
    slug: studioAccount.subject.slug,
    role: "",
  });
  const [recovered, setRecovered] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const en = language === "en";
  const authenticated = signedIn && !loggedOut;
  const links = workspaceLinks.map((item) => {
    const target = resolveFrameworkLink(item.path);
    const href = typeof target === "string" ? target : target.href;
    return {
      href: en ? href.replace(/--default$/, "--english") : href,
      label: item[language],
    };
  });
  function exit() {
    setLoggedOut(true);
    onSignOut?.();
  }
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant={variant}
      lang={language}
    >
      <AccountProvider
        user={user}
        account={{
          ...studioAccount,
          email: user.email,
          profile: {
            ...studioAccount.profile,
            title: user.name,
            avatar: user.avatar,
          },
        }}
        onProfileChange={(updates) =>
          setUser((previous) => ({ ...previous, ...updates }))
        }
        onEmailChange={(email) =>
          setUser((previous) => ({ ...previous, email }))
        }
        signedIn={authenticated}
        onSignOut={exit}
      >
        <Layout
          variant="website"
          language={language}
          activeHref={path}
          signedIn={authenticated}
          footer={
            path === "/ecommerce" ||
            path.startsWith("/ecommerce/stores/") ||
            path.startsWith("/crm/") ||
            path.startsWith("/rbac/subjects/publications") ||
            path.startsWith("/rbac/subjects/ecommerce-module/")
              ? "default"
              : "compact"
          }
          cartButton={cartButton}
          cartDrawer={cartDrawer}
          subjectAccount={
            <RbacModuleSubject
              variant="me-account"
              workspaceLinks={links}
              signedIn={authenticated}
              language={language}
            />
          }
        >
          <div data-ds-page={"host.page." + variant} data-ds-route={path}>
            {!authenticated ? (
              <WebsiteBuilderModuleWidget
                variant="content-ecommerce-default"
                title={title}
              >
                <p role="status">
                  {en
                    ? "Sign in to open this page."
                    : "Войдите, чтобы открыть страницу."}{" "}
                  <a
                    className="font-medium underline underline-offset-4"
                    target="_top"
                    href={storyHref(
                      hostPages[
                        "/rbac/subject/authentication/email-and-password"
                      ],
                    )}
                  >
                    {en ? "Sign in again" : "Войти снова"}
                  </a>
                </p>
              </WebsiteBuilderModuleWidget>
            ) : state === "loading" || (state === "error" && !recovered) ? (
              <WebsiteBuilderModuleWidget
                variant="content-ecommerce-default"
                title={title}
              >
                {state === "loading" ? (
                  <div
                    role="status"
                    className="space-y-4 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground"
                  >
                    {en ? "Loading…" : "Загрузка…"}
                    <div
                      aria-hidden
                      className="mt-4 h-4 w-2/3 rounded bg-muted motion-safe:animate-pulse"
                    />
                    <div
                      aria-hidden
                      className="h-4 w-1/3 rounded bg-muted motion-safe:animate-pulse"
                    />
                  </div>
                ) : (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5"
                  >
                    <p>
                      {en
                        ? "Couldn’t load the data."
                        : "Не удалось загрузить данные."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setRecovered(true)}
                      className="min-h-11 rounded-xl border border-input px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {en ? "Try again" : "Повторить"}
                    </button>
                  </div>
                )}
              </WebsiteBuilderModuleWidget>
            ) : (
              children
            )}
          </div>
        </Layout>
      </AccountProvider>
    </div>
  );
}
