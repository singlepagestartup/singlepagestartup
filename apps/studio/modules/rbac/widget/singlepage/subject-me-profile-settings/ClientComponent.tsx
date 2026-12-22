"use client";
import type {
  IComponentProps,
  SubjectMeProfileSettingsProps,
} from "./interface";
export type { SubjectMeProfileSettingsProps } from "./interface";

import { Component as SharedIcon } from "../../../../shared/icon";

import {
  forwardRef as forwardRefPresentation,
  type SVGProps,
  forwardRef as forwardRefControl,
  type ButtonHTMLAttributes as ButtonControlProps,
  useId,
  useState,
} from "react";
import { AccountSelect as Select } from "./AccountSelect";
import { twMerge as twMergePresentation } from "tailwind-merge";
import { Component as WebsiteBuilderModuleButton } from "../../../../website-builder/button/index";
import type IconGlyphs from "../../../../shared/icon/singlepage/phosphor/icons.json";
import { Component as Subject } from "../../../subject/index";
import { useStudioAccount } from "../../../subject/singlepage/me/account/Account";
import { studioAccount } from "../../../subject/singlepage/me/account/fixture";
interface IModuleIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}
type IconName = keyof typeof IconGlyphs;
function createIcon(name: IconName) {
  const Component = forwardRefPresentation<SVGSVGElement, IModuleIconProps>(
    function ModuleGlyph({ className, size = 20, children, ...props }, ref) {
      return (
        <span className="contents">
          <Icon
            name={name}
            className={twMergePresentation("h-5 w-5", className)}
            svgProps={{ ...props, ref, width: size, height: size }}
          />
        </span>
      );
    },
  );
  Component.displayName = `Phosphor(${name})`;
  return Component;
}
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

export function SubjectMeProfileSettings({
  variant = "subject-me-profile-settings",
  initialSection = "profile",
  profileId,
}: IComponentProps = {}) {
  const session = useStudioAccount();
  const [activeSection, setActiveSection] = useState<string>(initialSection);
  const [signedOut, setSignedOut] = useState(false);
  const id = useId();
  const sections = [
    {
      id: "profile",
      label: "Профиль",
      content: (
        <Subject
          variant="me-social-module-profile-id-settings"
          profileId={profileId ?? session.account.profile?.id}
        />
      ),
    },
    {
      id: "sign-in",
      label: "Способы входа",
      content: <Subject variant="me-identity-find-information" />,
    },
    {
      id: "transfers",
      label: "Переводы",
      href: "/?path=/story/modules-rbac-models-widget-singlepage-subject-me-wallets-preview--overview",
    },
    {
      id: "orders",
      label: "Заказы",
      href: "/?path=/story/modules-rbac-models-widget-singlepage-subject-me-customer-orders--default",
    },
    {
      id: "chats",
      label: "Чаты",
      href: "/?path=/story/modules-rbac-models-widget-singlepage-subject-me-social-module-profile-chat-list-default--default",
    },
    {
      id: "purchases",
      label: "Покупки",
      content: <Subject variant="me-ecommerce-module-order-list" />,
    },
    {
      id: "data",
      label: "Данные и конфиденциальность",
      content: (
        <div className="space-y-4">
          <Subject
            variant="me-delete"
            title="Данные и конфиденциальность"
            description="Подтвердите удаление аккаунта в примере. Данные сервера не изменятся."
            actionLabel="Удалить аккаунт"
            subject={session.account.subject ?? studioAccount.subject}
          />
          <details className="rounded-xl border border-border px-5 py-4 text-sm">
            <summary className="cursor-pointer font-medium">
              Если изменение не сохраняется
            </summary>
            <p className="mt-3 text-muted-foreground">
              При ошибке прежняя настройка сохраняется. Повторите изменение или
              проверьте результат перед новой попыткой.
            </p>
          </details>
        </div>
      ),
    },
  ];
  return (
    <section
      className="w-full bg-muted py-6 font-default text-foreground sm:py-8"
      data-ds-block="rbac.widget.subject-me-profile-settings"
      data-ds-imports="rbac.subject.me-social-module-profile-id-settings rbac.subject.me-identity-find-information rbac.subject.me-ecommerce-module-order-list rbac.subject.me-delete"
      data-ds-layer="singlepage"
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Настройки аккаунта
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Измените профиль, настройте способы входа и посмотрите данные
              аккаунта.
            </p>
          </div>
          <Button
            variant="secondary"
            type="button"
            disabled={signedOut}
            onClick={() => {
              session.signOut();
              setSignedOut(true);
            }}
          >
            <LogOut className="size-4" />
            {signedOut ? "Вы вышли из аккаунта" : "Выйти"}
          </Button>
        </header>
        {signedOut ? (
          <p
            role="status"
            className="rounded-xl border border-border bg-card p-6"
          >
            Вы вышли из аккаунта.{" "}
            <a
              className="underline"
              href="/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-authentication-select-method--default"
              target="_top"
            >
              Войти снова
            </a>
          </p>
        ) : (
          <div className="grid min-w-0 items-start gap-6 md:grid-cols-[12rem_minmax(0,1fr)]">
            <div className="min-w-0 md:hidden">
              <label
                className="mb-2 block text-sm font-medium"
                htmlFor={`${id}-select`}
              >
                Раздел настроек
              </label>
              <Select
                id={`${id}-select`}
                aria-label="Раздел настроек"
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
              aria-label="Настройки"
              className="sticky top-24 hidden space-y-1 md:block"
            >
              {sections.map(({ id: sectionId, label, href }) =>
                href ? (
                  <a
                    key={sectionId}
                    href={href}
                    target="_top"
                    className="flex min-h-12 items-center rounded-xl px-7 py-3 text-sm font-medium text-muted-foreground hover:bg-card"
                  >
                    {label}
                  </a>
                ) : (
                  <button
                    key={sectionId}
                    id={`${id}-nav-${sectionId}`}
                    aria-controls={`${id}-panel-${sectionId}`}
                    aria-current={
                      activeSection === sectionId ? "page" : undefined
                    }
                    onClick={() => setActiveSection(sectionId)}
                    type="button"
                    className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${activeSection === sectionId ? "bg-card" : "text-muted-foreground hover:bg-card"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-5 w-1 shrink-0 rounded-full ${activeSection === sectionId ? "bg-primary text-primary-foreground" : "bg-transparent"}`}
                    />
                    {label}
                  </button>
                ),
              )}
            </nav>
            <div className="min-w-0">
              {sections.map(({ id: sectionId, label, content }) => (
                <div
                  key={sectionId}
                  id={`${id}-panel-${sectionId}`}
                  role="region"
                  aria-label={label}
                  hidden={activeSection !== sectionId}
                  className="min-w-0"
                >
                  {content}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
const LogOut = createIcon("sign-out");
const Button = forwardRefControl<
  HTMLButtonElement,
  ButtonControlProps<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "plain" | "danger";
  }
>(function Button({ variant = "primary", ...props }, ref) {
  return (
    <WebsiteBuilderModuleButton
      {...props}
      variant="control"
      appearance={variant}
      ref={ref}
    />
  );
});
