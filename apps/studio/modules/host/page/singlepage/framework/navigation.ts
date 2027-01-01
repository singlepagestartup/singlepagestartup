import type { FrameworkLinkResolver } from "./interface";
import { hostPages, matchHostPage, storyHref, adminStory } from "./routes";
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
    story: "ecommerce-module-product-slug",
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
  const [raw] = href.split(/[?#]/);
  if (!raw.startsWith("/") || raw.startsWith("//")) return href;
  const path = raw.replace(/^\/(en|ru)(?=\/|$)/, "").replace(/\/+$/, "") || "/";
  const pathname =
    path === "/framework" || path === "/rbac/subject/authentication/logout"
      ? "/"
      : path === "/reset-password"
        ? "/rbac/subject/authentication/email-and-password/reset-password"
        : path;
  if (pathname === "/admin" || pathname.startsWith("/admin/"))
    return { href: storyHref(adminStory), target: "_top" };
  const route = matchHostPage(pathname);
  if (!route) return href;
  const slug = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (route === "/ecommerce/products/[ecommerce.products.slug]") {
    const product =
      slug === "wallet-rub-deposit"
        ? "/ecommerce"
        : slug === "website-development" || slug.startsWith("framework-")
          ? "/framework/services/[ecommerce.products.slug]"
          : route;
    return { href: storyHref(hostPages[product]), target: "_top" };
  }
  const arg = route.startsWith("/blog/categories/")
    ? "categorySlug"
    : route.startsWith("/blog/articles/")
      ? "articleSlug"
      : undefined;
  // Storybook args are for fixture slugs only. Never forward a query or a token.
  const args =
    arg && /^[a-zA-Z0-9_-]+$/.test(slug)
      ? "&args=" + encodeURIComponent(arg + ":" + slug)
      : "";
  return { href: storyHref(hostPages[route]) + args, target: "_top" };
};
