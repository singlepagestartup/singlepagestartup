"use client";
import { CircleAlert, LockKeyhole } from "lucide-react";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import {
  WorkspaceNotice,
  WorkspaceTableSkeleton,
  type WorkspaceList,
} from "../../../../shared/record-table";
import { useWorkspaceHistory } from "../../../../rbac/useWorkspaceHistory";
import { PublicProfile, publicProfilePath } from "./PublicProfile";
import { useState, type ReactNode } from "react";
import { Component as Layout } from "../../../layout";
import { AccountProvider } from "../../../../rbac/subject/singlepage/me/account/Account";
import type { RbacStudioAuthUser } from "../../../../rbac/shared";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { hostPages, storyHref } from "../framework/routes";
import { profileLayout, profileNavigation } from "../framework/profile";

interface IWorkspacePageProps {
  variant: string;
  path: string;
  title: string;
  language?: "ru" | "en";
  state?: "ready" | "loading" | "error";
  children: ReactNode;
  cartButton?: ReactNode;
  cartDrawer?: ReactNode;
  initialCartItems?: import("../../../../ecommerce/cart/shared").CartItem[];
  signedIn?: boolean;
  isAdmin?: boolean;
  guestContent?: ReactNode;
  list?: WorkspaceList;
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
  initialCartItems,
  signedIn = true,
  isAdmin = studioAccount.isAdmin,
  guestContent,
  list,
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
  // Saved Studio edits live only in this example. Keep them out of link
  // parameters and restore the form with Back, as in the order workspace.
  const [profileEdited, setProfileEdited] = useState(false);
  const [viewProfile, setViewProfile] = useState(false);
  const recordProfile = useWorkspaceHistory<boolean>(false, setViewProfile);
  const showProfile = authenticated && viewProfile;
  const activePath = showProfile ? publicProfilePath : path;
  const profile = authenticated && profileNavigation(activePath, language);
  const content =
    !authenticated && guestContent ? (
      guestContent
    ) : !authenticated ? (
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={title}
      >
        <WorkspaceNotice
          icon={LockKeyhole}
          title={
            loggedOut
              ? en
                ? "You’ve signed out"
                : "Вы вышли из аккаунта"
              : en
                ? "Sign in required"
                : "Войдите в аккаунт"
          }
          description={
            en
              ? "Sign in to view this page."
              : "Чтобы открыть эту страницу, войдите в аккаунт."
          }
          action={{
            href: storyHref(
              hostPages["/rbac/subject/authentication/select-method"],
            ),
            label: loggedOut
              ? en
                ? "Sign in again"
                : "Войти снова"
              : en
                ? "Sign in"
                : "Войти",
          }}
        />
      </WebsiteBuilderModuleWidget>
    ) : state === "loading" || (state === "error" && !recovered) ? (
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={title}
        action={
          state === "loading" && list && list !== "orders" ? (
            <Skeleton
              aria-hidden
              className="h-11 w-40 rounded-xl bg-foreground/10 motion-reduce:animate-none"
            />
          ) : undefined
        }
      >
        {state === "loading" && list ? (
          <WorkspaceTableSkeleton list={list} language={language} />
        ) : state === "loading" ? (
          <div
            role="status"
            className="space-y-4 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground"
          >
            <span className="sr-only">{en ? "Loading…" : "Загрузка…"}</span>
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
          <WorkspaceNotice
            icon={CircleAlert}
            role="alert"
            title={
              en ? "Couldn’t load the data." : "Не удалось загрузить данные."
            }
            description={
              en
                ? "Check your internet connection and try again."
                : "Проверьте подключение к интернету и попробуйте ещё раз."
            }
            action={{
              label: en ? "Try again" : "Повторить",
              onClick: () => setRecovered(true),
            }}
          />
        )}
      </WebsiteBuilderModuleWidget>
    ) : (
      children
    );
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
          isAdmin,
          email: user.email,
          profile: {
            ...studioAccount.profile,
            title: user.name,
            avatar: user.avatar,
          },
        }}
        onProfileChange={(updates) => {
          setUser((previous) => ({ ...previous, ...updates }));
          setProfileEdited(true);
        }}
        onOpenProfile={
          profileEdited
            ? () => {
                if (viewProfile) return;
                recordProfile(true);
                setViewProfile(true);
                window.scrollTo(0, 0);
              }
            : undefined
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
          activeHref={activePath}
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
          initialCartItems={initialCartItems}
          cartButton={profile ? null : cartButton}
          cartDrawer={profile ? null : cartDrawer}
        >
          <div data-ds-page={"host.page." + variant} data-ds-route={activePath}>
            {showProfile ? (
              <PublicProfile />
            ) : profile ? (
              <Layout
                variant="profile"
                language={language}
                activePath={profile.activePath}
                items={profile.items}
                layoutId={profileLayout.layoutId}
                layoutsToWidgets={profileLayout.layoutsToWidgets}
                widgetsToExternalWidgets={
                  profileLayout.widgetsToExternalWidgets
                }
              >
                {content}
              </Layout>
            ) : (
              content
            )}
          </div>
        </Layout>
      </AccountProvider>
    </div>
  );
}
