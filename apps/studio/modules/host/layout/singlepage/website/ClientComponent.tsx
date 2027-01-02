"use client";
import type { IComponentProps } from "./interface";
export type { IWebsiteLayoutProps } from "./interface";

import {
  checkoutPages,
  storyHref,
} from "../../../page/singlepage/framework/routes";
import {
  resolveFrameworkLink,
  accountNavigation,
} from "../../../page/singlepage/framework/navigation";
import { useCallback, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget/index";
import { Component as RbacModuleSubject } from "../../../../rbac/subject/index";
import { Component as EcommerceModuleCart } from "../../../../ecommerce/cart/index";
import {
  defaultCartItems,
  getCartTotals,
  type CartItem,
} from "../../../../ecommerce/cart/shared";

export function Component({
  variant = "website",
  children,
  activeHref = "/",
  language,
  footer = "compact",
  signedIn,
  subjectAccount,
  cartButton,
  cartDrawer,
  cartCount,
  initialCartItems = defaultCartItems,
}: Omit<IComponentProps, "variant"> & {
  variant?: "website" | "default";
} = {}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CartItem[]>(() =>
    initialCartItems.map((item) => ({ ...item })),
  );
  const openCart = useCallback(() => setOpen(true), []);
  const closeCart = useCallback(() => setOpen(false), []);
  const clearCart = useCallback(() => setItems([]), []);
  const increase = useCallback(
    (item: CartItem) =>
      setItems((current) =>
        current.map((value) =>
          value.id === item.id
            ? { ...value, quantity: value.quantity + 1 }
            : value,
        ),
      ),
    [],
  );
  const decrease = useCallback(
    (item: CartItem) =>
      setItems((current) =>
        current
          .map((value) =>
            value.id === item.id
              ? { ...value, quantity: value.quantity - 1 }
              : value,
          )
          .filter((value) => value.quantity > 0),
      ),
    [],
  );
  const remove = useCallback(
    (item: CartItem) =>
      setItems((current) => current.filter((value) => value.id !== item.id)),
    [],
  );
  function link(label: string, path: string) {
    const destination = resolveFrameworkLink(path);
    return {
      label,
      ...(typeof destination === "string"
        ? { href: destination, target: "_top" as const }
        : destination),
    };
  }
  const compact = footer === "compact";
  return (
    <div
      data-ds-block={
        variant === "default" ? "host.layout.default" : "host.layout.website"
      }
      className="flex min-h-screen min-w-0 flex-col bg-muted text-foreground antialiased"
      data-module="host"
      data-model="layout"
      data-variant={variant}
    >
      <WebsiteBuilderModuleWidget
        variant="navbar-default"
        catalog={
          language === "ru" &&
          compact &&
          !activeHref.startsWith("/social/chats")
        }
        language={language}
        activeHref={activeHref}
        subjectAccount={
          subjectAccount === undefined ? (
            <RbacModuleSubject
              {...accountNavigation(language ?? "ru")}
              variant="me-account"
              signedIn={signedIn}
              language={language}
            />
          ) : (
            subjectAccount
          )
        }
        cartButton={
          cartButton === undefined ? (
            <EcommerceModuleCart
              variant="button-default"
              count={cartCount ?? getCartTotals(items).itemCount}
              onClick={openCart}
            />
          ) : (
            cartButton
          )
        }
      />
      <main
        className={
          language === "ru" && !activeHref.startsWith("/social/chats")
            ? "min-h-screen min-w-0 flex-1"
            : "min-w-0 flex-1"
        }
      >
        {children}
      </main>
      {language === "ru" ? (
        <WebsiteBuilderModuleWidget
          variant="footer-default"
          siteLinksLabel={
            activeHref.startsWith("/social/chats") ? "Разделы сайта" : undefined
          }
          description={
            compact
              ? "Помогаем создавать и развивать сайты, магазины и веб-сервисы на фреймворке с открытым исходным кодом."
              : "Создайте свой продукт на Code Framework."
          }
          columns={[
            {
              title: "Разработка",
              links: [
                link("Главная", "/"),
                link("Модули", "/framework/modules"),
                link(
                  "Документация",
                  "https://github.com/singlepagestartup/singlepagestartup#readme",
                ),
              ],
            },
            {
              title: compact ? "Ваш проект" : "Подготовка",
              links: [
                link("Услуги", "/framework/services"),
                ...(compact ? [] : [link("О проекте", "/about")]),
              ],
            },
            {
              title: compact ? "Материалы" : "Изучение",
              links: [
                link("Блог", "/blog"),
                link("Статьи о фронтенде", "/blog/categories/frontend"),
                link("Статьи о бэкенде", "/blog/categories/backend"),
                link("Статьи о DevOps", "/blog/categories/devops"),
                ...(compact ? [] : [link("Авторы", "/authors")]),
              ],
            },
          ]}
          legalLinks={[
            link(
              "Лицензия на код",
              "https://github.com/singlepagestartup/singlepagestartup/blob/main/LICENSE",
            ),
          ]}
        />
      ) : (
        <WebsiteBuilderModuleWidget
          variant={
            activeHref.startsWith("/social/chats") || footer === "default"
              ? "footer-default"
              : "footer-compact"
          }
          siteLinksLabel={
            activeHref.startsWith("/social/chats") ? "Site links" : undefined
          }
        />
      )}
      {cartDrawer ??
        (cartButton === undefined && (
          <EcommerceModuleCart
            variant="drawer-default"
            checkoutHref={
              storyHref(checkoutPages["/checkout"]) +
              "&args=cartQuantity:" +
              getCartTotals(items).itemCount +
              ";language:" +
              (language ?? "en")
            }
            items={items}
            isOpen={open}
            onClose={closeCart}
            onIncrease={increase}
            onDecrease={decrease}
            onRemove={remove}
            onClear={clearCart}
          />
        ))}
    </div>
  );
}
