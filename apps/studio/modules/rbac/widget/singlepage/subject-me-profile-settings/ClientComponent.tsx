"use client";
import { useId, useState } from "react";
import {
  UserRound,
  LogOut,
  LibraryBig,
  MessagesSquare,
  ShieldCheck,
  KeyRound,
  Wallet,
  ShoppingBag,
  Package,
} from "lucide-react";
import { AccountSelect as Select } from "./AccountSelect";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as Subject } from "../../../subject";
import { useStudioAccount } from "../../../subject/singlepage/me/account/Account";

import { variant, type IComponentProps } from "./interface";
export type { SubjectMeProfileSettingsProps } from "./interface";

const item =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-border focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none";
const fallbackStory = "/?path=/story/modules-host-models-page-singlepage-";

export function SubjectMeProfileSettings({
  initialSection = "profile",
  profileId,
  language = "ru",
  resolveLink,
}: IComponentProps = {}) {
  const session = useStudioAccount();
  const [activeSection, setActiveSection] = useState<string>(initialSection);
  const [signedOut, setSignedOut] = useState(false);
  const id = useId();
  const en = language === "en";
  function link(path: string, story: string) {
    const target = resolveLink?.(path);
    const href =
      typeof target === "string"
        ? target
        : (target?.href ?? fallbackStory + story + "--default");
    return !en && href.startsWith("/?path=/story/")
      ? href + "&args=language:ru"
      : href;
  }
  const sections = [
    {
      id: "profile",
      icon: UserRound,
      label: en ? "Profile" : "Профиль",
      content: (
        <Subject
          variant="me-social-module-profile-id-settings"
          profileId={profileId ?? session.account.profile?.id}
          language={language}
          title={en ? "Profile" : "Профиль"}
          description=""
          saveLabel={en ? "Save profile" : "Сохранить профиль"}
        />
      ),
    },
    {
      id: "sign-in",
      icon: KeyRound,
      label: en ? "Sign-in methods" : "Способы входа",
      content: (
        <Subject
          variant="me-identity-find-information"
          language={language}
          title={en ? "Sign-in methods" : "Способы входа"}
          description={
            en
              ? "Manage the ways you sign in to your account."
              : "Выберите, как входить в аккаунт."
          }
        />
      ),
    },
    {
      id: "transfers",
      icon: Wallet,
      label: en ? "Accounts and exchange" : "Счета и обмен",
      href: link(
        "/rbac/subjects/billing-module/wallets",
        "rbac-module-subject-me-wallet-accounts",
      ),
    },
    {
      id: "orders",
      icon: Package,
      label: en ? "Orders" : "Заказы",
      href: link(
        "/rbac/subjects/orders",
        "rbac-module-subject-me-customer-orders",
      ),
    },
    {
      id: "chats",
      icon: MessagesSquare,
      label: en ? "Chats" : "Чаты",
      href: link("/social/chats", "social-module-chat-list"),
    },
    {
      id: "publications",
      icon: LibraryBig,
      label: en ? "My publications" : "Мои публикации",
      href: link(
        "/rbac/subjects/publications",
        "rbac-module-subject-me-blog-module-publication-workspace",
      ),
    },
    {
      id: "purchases",
      icon: ShoppingBag,
      label: en ? "Purchases" : "Покупки",
      content: <Subject variant="me-ecommerce-module-order-list" />,
    },
    {
      id: "data",
      icon: ShieldCheck,
      label: en ? "Data and privacy" : "Данные и конфиденциальность",
      content: (
        <div className="grid gap-3 rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-3 text-xl font-semibold">
            <span className="grid size-10 place-items-center rounded-xl bg-muted">
              <ShieldCheck
                className="size-5 text-muted-foreground"
                aria-hidden
              />
            </span>
            {en ? "Materials and removal" : "Материалы и удаление"}
          </h2>
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">
            {en
              ? "The service sends the materials needed to process your requests to external AI providers."
              : "Для выполнения ваших запросов сервис передаёт нужные материалы внешним ИИ-провайдерам."}
          </p>
          <details className="text-sm leading-6">
            <summary className="cursor-pointer font-medium">
              {en ? "Before you share a file" : "Перед отправкой файла"}
            </summary>
            <p className="mt-2 text-muted-foreground">
              {en
                ? "Remove passwords and personal details that aren’t needed for the task. Only share files you have permission to use."
                : "Уберите пароли и лишние персональные данные. Отправляйте только те файлы, на использование которых у вас есть разрешение."}
            </p>
          </details>
        </div>
      ),
    },
  ];
  return (
    <section
      className="w-full bg-muted font-default text-foreground"
      data-ds-block="rbac.widget.subject-me-profile-settings"
      data-ds-imports="rbac.subject.me-social-module-profile-id-settings rbac.subject.me-identity-find-information rbac.subject.me-ecommerce-module-order-list"
      data-ds-layer="singlepage"
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={en ? "Account settings" : "Настройки аккаунта"}
        action={
          !signedOut && (
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted active:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              type="button"
              onClick={() => {
                session.signOut();
                setSignedOut(true);
              }}
            >
              <LogOut
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {en ? "Sign out" : "Выйти"}
            </button>
          )
        }
      >
        {signedOut ? (
          <p
            role="status"
            className="rounded-2xl border border-border bg-card p-5"
          >
            {en ? "You signed out." : "Вы вышли из аккаунта."}{" "}
            <a
              className="underline"
              href="/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method-split--default"
              target="_top"
            >
              {en ? "Sign in again" : "Войти снова"}
            </a>
          </p>
        ) : (
          <div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(14rem,24%)_minmax(0,1fr)]">
            <div className="min-w-0 md:hidden">
              <label
                className="mb-2 block text-sm font-medium"
                htmlFor={id + "-select"}
              >
                {en ? "Settings section" : "Раздел настроек"}
              </label>
              <Select
                id={id + "-select"}
                className="min-h-12 w-full rounded-xl border border-input bg-card px-4 py-2 text-left text-base whitespace-normal focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-label={en ? "Settings section" : "Раздел настроек"}
                value={activeSection}
                onValueChange={(value) => {
                  const href = sections.find((item) => item.id === value)?.href;
                  if (href) window.open(href, "_top");
                  else setActiveSection(value);
                }}
                options={sections.map(({ id, label }) => ({
                  value: id,
                  label,
                }))}
              />
            </div>
            <nav
              aria-label={en ? "Settings" : "Настройки"}
              className="sticky top-24 hidden min-w-0 space-y-1 rounded-2xl border border-border bg-card p-3 md:block"
            >
              {sections.map(({ id: sectionId, label, href, icon: Icon }) =>
                href ? (
                  <a
                    key={sectionId}
                    href={href}
                    target="_top"
                    className={
                      item + " text-muted-foreground hover:text-foreground"
                    }
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    {label}
                  </a>
                ) : (
                  <button
                    key={sectionId}
                    aria-controls={id + "-panel-" + sectionId}
                    aria-current={
                      activeSection === sectionId ? "page" : undefined
                    }
                    onClick={() => setActiveSection(sectionId)}
                    type="button"
                    className={
                      item +
                      (activeSection === sectionId
                        ? " bg-muted font-semibold"
                        : " text-muted-foreground hover:text-foreground")
                    }
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    {label}
                  </button>
                ),
              )}
            </nav>
            <div className="min-w-0">
              {sections.map(
                ({ id: sectionId, label, content }) =>
                  content && (
                    <div
                      key={sectionId}
                      id={id + "-panel-" + sectionId}
                      role="region"
                      aria-label={label}
                      hidden={activeSection !== sectionId}
                      className="min-w-0"
                    >
                      {content}
                    </div>
                  ),
              )}
            </div>
          </div>
        )}
      </WebsiteBuilderModuleWidget>
    </section>
  );
}
