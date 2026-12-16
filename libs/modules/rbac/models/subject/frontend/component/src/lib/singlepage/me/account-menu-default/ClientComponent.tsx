"use client";
import Link from "next/link";
import { publicationHref } from "@sps/rbac/models/subject/sdk/model";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  BookOpen,
  ChevronDown,
  LogOut,
  MessageCircle,
  Receipt,
  Settings,
  Store,
  Wallet,
} from "lucide-react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as SocialModuleProfile } from "@sps/social/models/profile/frontend/component";
import type {
  IComponentPropsExtended,
  IAccountEmailProps,
  IAccountAvatarProps,
  IAccountMenuProps,
} from "./interface";
import { Icon } from "@sps/ui-adapter";
import { internationalization } from "@sps/shared-configuration";

export function Component(props: IComponentPropsExtended) {
  return (
    <AccountMenu
      language={props.language}
      settingsSelected={props.settingsSelected}
      subjectId={props.data.id}
      subjectSlug={props.data.slug}
      profile={props.accountProfile}
      accountIdentities={props.accountIdentities}
      accountAvatar={props.accountAvatar}
    />
  );
}

function AccountEmail({ identities }: IAccountEmailProps) {
  return identities?.map(
    (identity) =>
      identity.email && (
        <span
          key={identity.id}
          className="mt-1 block break-all text-xs text-muted-foreground"
        >
          {identity.email}
        </span>
      ),
  );
}

function AccountFunds({
  subjectId,
  language,
}: {
  subjectId: string;
  language: string;
}) {
  const { data } = subjectApi.walletAccounts({ id: subjectId });
  const wallet = data?.wallets.find(
    (wallet) => wallet.id === data.preferredWalletId,
  );
  const balances = wallet?.balances.flatMap((balance) => {
    const currency = data?.currencies.find((c) => c.id === balance.currencyId);
    return currency && ["USD", "RUB"].includes(currency.code)
      ? [{ currency, balance }]
      : [];
  });
  if (!wallet || !balances?.length) return null;
  return (
    <div className="mt-2 space-y-0.5 text-xs">
      <span className="block break-words text-muted-foreground">
        {language === "ru" ? "Доступно" : "Available"} · {wallet.title}
      </span>
      {balances.map(({ currency, balance }) => (
        <span key={currency.id} className="block tabular-nums">
          {formatCurrencyAmount(balance.available, language)} {currency.code}
        </span>
      ))}
    </div>
  );
}

function AccountAvatar(props: IAccountAvatarProps) {
  return (
    <SocialModuleProfile
      isServer={false}
      variant="chat-profile-avatar"
      language={props.language}
      data={props.profile}
      className="size-8"
      file={props.avatar?.file ?? null}
      fallback={props.fallback}
    />
  );
}

function AccountMenu({
  subjectId,
  subjectSlug,
  profile,
  language = internationalization.defaultLanguage.code,
  settingsSelected,
  accountIdentities,
  accountAvatar,
}: IAccountMenuProps) {
  const localeBase = `/${language}`;
  const logout = subjectApi.authenticationLogout({});
  const name =
    profile?.title?.[language] ||
    profile?.title?.en ||
    profile?.slug ||
    subjectSlug ||
    (language === "ru" ? "Мой аккаунт" : "My account");
  const fallbackAvatar = (
    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted">
      <Icon name="user-circle" size={24} className="size-6" />
    </span>
  );
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant="me-account-menu-default"
      data-id={subjectId}
    >
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={`${name}, ${language === "ru" ? "меню аккаунта" : "account menu"}`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-muted data-[state=open]:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {profile ? (
              <AccountAvatar
                subjectId={subjectId}
                language={language}
                profile={profile}
                fallback={fallbackAvatar}
                avatar={accountAvatar}
              />
            ) : (
              fallbackAvatar
            )}
            <span className="hidden sm:block">
              <span
                title={name}
                className="block max-w-32 truncate text-sm font-semibold"
              >
                {name}
              </span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className="z-[110] w-64 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-card p-2 font-default text-foreground shadow-lg"
          >
            <DropdownMenu.Label className="px-3 py-2">
              <span className="block truncate text-sm font-semibold">
                {name}
              </span>
              <AccountEmail identities={accountIdentities} />
              <AccountFunds subjectId={subjectId} language={language} />
            </DropdownMenu.Label>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/rbac/subjects/wallets`}
                className={menuItemClassName}
              >
                <Wallet aria-hidden="true" className="size-5" />
                {language === "ru"
                  ? "Кошельки и обмен"
                  : "Wallets and exchange"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/ecommerce`}
                className={menuItemClassName}
              >
                <Receipt aria-hidden="true" className="size-5" />
                {language === "ru" ? "Пополнить в рублях" : "Deposit RUB"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/rbac/subjects/settings`}
                aria-current={settingsSelected ? "page" : undefined}
                className={menuItemClassName}
              >
                <Settings className="size-5" />
                {language === "ru" ? "Настройки" : "Settings"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/rbac/subjects/orders`}
                className={menuItemClassName}
              >
                <Receipt aria-hidden="true" className="size-5" />
                {language === "ru" ? "Заказы" : "Orders"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/social/chats`}
                className={menuItemClassName}
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                {language === "ru" ? "Чаты" : "Chats"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={`${localeBase}/crm/workspace`}
                className={menuItemClassName}
              >
                <Store aria-hidden="true" className="size-5" />
                {language === "ru" ? "Мои магазины" : "My stores"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={publicationHref({ language })}
                className={menuItemClassName}
              >
                <BookOpen aria-hidden="true" className="size-5" />
                {language === "ru" ? "Мои публикации" : "My publications"}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item asChild disabled={logout.isPending}>
              <button
                type="button"
                disabled={logout.isPending}
                onClick={() =>
                  logout.mutate({
                    redirectTo: `${localeBase}/rbac/subject/authentication/email-and-password`,
                  })
                }
                className={`${menuItemClassName} w-full disabled:opacity-50`}
              >
                <LogOut className="size-5" />
                {logout.isPending
                  ? language === "ru"
                    ? "Выход…"
                    : "Signing out…"
                  : language === "ru"
                    ? "Выйти"
                    : "Sign out"}
              </button>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

const menuItemClassName =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none data-highlighted:bg-muted data-highlighted:text-foreground";
