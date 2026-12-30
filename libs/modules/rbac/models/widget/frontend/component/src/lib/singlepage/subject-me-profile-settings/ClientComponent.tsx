"use client";
import { useId, useState } from "react";
import {
  KeyRound,
  LibraryBig,
  MessagesSquare,
  Package,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  Wallet,
} from "lucide-react";
import { ProfileSettingsPanel } from "@sps/social/models/profile/frontend/component";
import { Select, Icon } from "@sps/ui-adapter";
import Link from "next/link";
import { publicationHref } from "@sps/rbac/models/subject/sdk/model";
import { usePathname, useRouter } from "next/navigation";
import { getLocalizedHref } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  Component as Subject,
  Component as Orders,
} from "@sps/rbac/models/subject/frontend/component";
import { internationalization } from "@sps/shared-configuration";
import type { IComponentPropsExtended, ISettingsProps } from "./interface";
export function Component(props: IComponentPropsExtended) {
  const language = props.language || internationalization.defaultLanguage.code;
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={props.variant}
      data-id={props.data.id}
      className="w-full min-w-0"
    >
      <Subject
        language={props.language}
        isServer={false}
        variant="authentication-me-default"
        unauthenticatedRedirectHref={`/${language}/rbac/subject/authentication/email-and-password`}
      >
        {({ data, authenticated }) =>
          data && authenticated ? (
            <Settings data={data} language={language} />
          ) : null
        }
      </Subject>
    </div>
  );
}
const sectionIcons = {
  Profile: UserRound,
  "Sign-in methods": KeyRound,
  Transfers: Wallet,
  Orders: Package,
  Chats: MessagesSquare,
  Publications: LibraryBig,
  Purchases: ShoppingBag,
  "Data and privacy": ShieldCheck,
};
const navItem =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2";
function Settings(props: ISettingsProps) {
  const ru = props.language === "ru";
  const pathname = usePathname();
  const router = useRouter();
  const id = useId();
  const [section, setSection] = useState<keyof typeof sectionIcons>("Profile");
  const logout = subjectApi.authenticationLogout({});
  const sectionLabels: Record<keyof typeof sectionIcons, string> = {
    Profile: ru ? "Профиль" : "Profile",
    "Sign-in methods": ru ? "Способы входа" : "Sign-in methods",
    Transfers: ru ? "Счета и обмен" : "Accounts and exchange",
    Orders: ru ? "Заказы" : "Orders",
    Chats: ru ? "Чаты" : "Chats",
    Publications: ru ? "Мои публикации" : "My publications",
    Purchases: ru ? "Покупки" : "Purchases",
    "Data and privacy": ru ? "Данные и конфиденциальность" : "Data and privacy",
  };
  const destinations: Partial<Record<string, string>> = {
    Transfers: getLocalizedHref(
      pathname,
      "/rbac/subjects/billing-module/wallets",
    ),
    Orders: getLocalizedHref(pathname, "/rbac/subjects/orders"),
    Publications: publicationHref({ language: props.language }),
    Chats: getLocalizedHref(pathname, "/social/chats"),
  };
  const sections = Object.keys(sectionIcons) as (keyof typeof sectionIcons)[];
  return (
    <section className="mx-auto w-full min-w-0 max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere]">
          {ru ? "Настройки аккаунта" : "Account settings"}
        </h1>
        <button
          type="button"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate({
              redirectTo: getLocalizedHref(
                pathname,
                "/rbac/subject/authentication/email-and-password",
              ),
            })
          }
          aria-busy={logout.isPending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
        >
          <Icon name="sign-out" className="size-4" />
          {ru ? "Выйти" : "Sign out"}
        </button>
      </header>
      <div className="grid min-w-0 items-start gap-6 md:grid-cols-[minmax(14rem,24%)_minmax(0,1fr)]">
        <div className="min-w-0 md:hidden">
          <label
            className="mb-2 block text-sm font-medium"
            htmlFor={`${id}-select`}
          >
            {ru ? "Раздел настроек" : "Settings section"}
          </label>
          <Select
            ui="shadcn"
            className="min-h-12 w-full rounded-xl border border-input bg-card px-4 py-2 text-left text-base whitespace-normal focus-visible:outline-2 focus-visible:outline-offset-2"
            id={`${id}-select`}
            aria-label={ru ? "Раздел настроек" : "Settings section"}
            value={section}
            onValueChange={(value) => {
              const href = destinations[value];
              if (href) router.push(href);
              else {
                const next = sections.find((key) => key === value);
                if (next) setSection(next);
              }
            }}
            options={sections.map((item) => ({
              value: item,
              label: sectionLabels[item],
            }))}
          />
        </div>
        <nav
          aria-label={ru ? "Настройки" : "Settings"}
          className="sticky top-24 hidden min-w-0 space-y-1 rounded-2xl border border-border bg-card p-3 md:block"
        >
          {sections.map((item) => {
            const Glyph = sectionIcons[item];
            const label = (
              <>
                <Glyph className="size-5 shrink-0" aria-hidden="true" />
                {sectionLabels[item]}
              </>
            );
            return destinations[item] ? (
              <Link
                key={item}
                href={destinations[item]!}
                className={
                  navItem + " text-muted-foreground hover:text-foreground"
                }
              >
                {label}
              </Link>
            ) : (
              <button
                key={item}
                type="button"
                aria-current={section === item ? "page" : undefined}
                onClick={() => setSection(item)}
                className={
                  navItem +
                  (section === item
                    ? " bg-muted font-semibold"
                    : " text-muted-foreground hover:text-foreground")
                }
              >
                {label}
              </button>
            );
          })}
        </nav>
        <section
          aria-label={
            section === "Purchases" ? undefined : sectionLabels[section]
          }
          className={
            section === "Purchases" || section === "Profile"
              ? "min-w-0"
              : "min-w-0 rounded-2xl border border-border bg-card p-5"
          }
        >
          {section === "Profile" && (
            <ProfileSettingsPanel className="sm:p-5">
              <Subject
                language={props.language}
                isServer={false}
                variant="me-social-module-profile-list-settings"
                dataSource="props"
                data={props.data}
              />
            </ProfileSettingsPanel>
          )}
          {section === "Sign-in methods" && (
            <Subject
              language={props.language}
              isServer={false}
              variant="me-identity-list-settings"
              data={props.data}
            />
          )}
          {section === "Purchases" && (
            <Orders
              language={props.language}
              isServer={false}
              variant="me-ecommerce-module-order-list"
              dataSource="props"
              data={props.data}
            />
          )}
          {section === "Data and privacy" && (
            <>
              <h2 className="flex items-center gap-3 text-xl font-semibold">
                <span className="grid size-10 place-items-center rounded-xl bg-muted">
                  <Icon name="shield" />
                </span>
                {ru ? "Материалы и удаление" : "Materials and removal"}
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {ru
                  ? "Для выполнения ваших запросов сервис передаёт нужные материалы внешним ИИ-провайдерам. Прочитайте, "
                  : "The service shares the materials needed to process your requests with external AI providers. Read "}
                <Link
                  className="underline"
                  href={getLocalizedHref(pathname, "/privacy")}
                >
                  {ru
                    ? "как обрабатываются и хранятся ваши материалы"
                    : "how your materials are processed and stored"}
                </Link>
                .
              </p>
            </>
          )}
        </section>
      </div>
    </section>
  );
}
