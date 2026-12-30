import type { FrameworkLinkResolver } from "./interface";
const prefix = "/?path=/story/modules-host-models-page-singlepage-";
export const workspaceLinks = [
  {
    path: "/crm/workspace",
    story: "rbac-module-subject-me-crm-module-store-workspace",
    ru: "Компании",
    en: "Companies",
  },
  {
    path: "/rbac/subjects/publications",
    story: "rbac-module-subject-me-blog-module-publication-workspace",
    ru: "Мои публикации",
    en: "My publications",
  },
  {
    path: "/rbac/subjects/orders",
    story: "rbac-module-subject-me-customer-orders",
    ru: "Заказы",
    en: "Orders",
  },
  {
    path: "/rbac/subjects/billing-module/wallets",
    story: "rbac-module-subject-me-wallet-accounts",
    ru: "Личные счета",
    en: "Personal accounts",
  },
  {
    path: "/ecommerce",
    story: "ecommerce-module-token-find",
    ru: "Пополнить счёт",
    en: "Add funds",
  },
  {
    path: "/social/chats",
    story: "social-module-chat-list",
    ru: "Чаты",
    en: "Chats",
  },
  {
    path: "/rbac/subjects/settings",
    story: "rbac-module-subject-me-settings",
    ru: "Настройки аккаунта",
    en: "Account settings",
  },
] as const;

export const resolveFrameworkLink: FrameworkLinkResolver = (href) => {
  const [pathname] = href.split(/[?#]/);
  let story: string | undefined = workspaceLinks.find(
    (link) => link.path === pathname,
  )?.story;
  let args: string | undefined;
  if (pathname === "/framework" || pathname === "/") story = "framework";
  else if (pathname === "/framework/services") story = "framework-service-list";
  else if (pathname.startsWith("/framework/services/")) {
    story = "framework-service-detail";
    args = `productSlug:${decodeURIComponent(pathname.slice("/framework/services/".length))}`;
  } else if (pathname === "/framework/modules") story = "framework-module-find";
  else if (pathname.startsWith("/framework/modules/")) {
    story = "framework-module-slug";
    args = `moduleSlug:${decodeURIComponent(pathname.slice(19))}`;
  } else if (pathname === "/blog") story = "blog-module-article-find";
  else if (pathname.startsWith("/blog/categories/")) {
    story = "blog-module-category-slug";
    args = `categorySlug:${decodeURIComponent(pathname.slice(17))}`;
  } else if (pathname.startsWith("/blog/articles/")) {
    story = "blog-module-article-slug";
    args = `articleSlug:${decodeURIComponent(pathname.slice(15))}`;
  } else if (
    pathname === "/rbac/subject/authentication/email-and-password/registration"
  )
    story = "rbac-module-subject-me-authentication-registration-split";
  else if (pathname === "/rbac/subject/authentication/email-and-password")
    story = "rbac-module-subject-me-authentication-select-method-split";
  else if (pathname === "/reset-password")
    story = "rbac-module-subject-me-authentication-reset-password";
  return story
    ? {
        href: `${prefix}${story}--default${args ? `&args=${encodeURIComponent(args)}` : ""}`,
        target: "_top",
      }
    : href;
};
