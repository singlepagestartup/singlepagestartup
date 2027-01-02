import type { FrameworkLinkResolver } from "./interface";
import {
  profilePages,
  billingPath,
  checkoutPages,
  hostPages,
  matchHostPage,
  storyHref,
  adminStory,
} from "./routes";
export const workspaceLinks = [
  {
    path: "/crm/workspace",
    story: "rbac-module-subject-me-crm-module-store-workspace",
    ru: "Компании",
    en: "Companies",
    icon: "house",
  },
  {
    path: "/rbac/subjects/publications",
    story: "rbac-module-subject-me-blog-module-publication-workspace",
    ru: "Статьи",
    en: "Articles",
    icon: "newspaper",
    adminOnly: true,
  },
  {
    path: "/rbac/subjects/orders",
    story: "rbac-module-subject-me-customer-orders",
    ru: "Заказы",
    en: "Orders",
    icon: "package",
  },
  {
    path: "/social/chats",
    story: "social-module-chat-list",
    ru: "Чаты",
    en: "Chats",
    icon: "chat-circle",
  },
  {
    path: "/rbac/subjects/settings",
    story: "rbac-module-subject-me-settings",
    ru: "Аккаунт",
    en: "Account",
    icon: "user-circle",
  },
] as const;

export function accountNavigation(language: "ru" | "en") {
  const args = "&args=language:" + language;
  return {
    profileHref: storyHref("social-module-profile-slug-author--profile") + args,
    workspaceLinks: workspaceLinks.map((item) => ({
      href: storyHref(hostPages[item.path]) + args,
      label: item[language],
      icon: item.icon,
      adminOnly: "adminOnly" in item && item.adminOnly,
    })),
  };
}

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
  if (Object.hasOwn(profilePages, pathname))
    return {
      href: storyHref(profilePages[pathname as keyof typeof profilePages]),
      target: "_top",
    };
  if (Object.hasOwn(checkoutPages, pathname))
    return {
      href: storyHref(checkoutPages[pathname as keyof typeof checkoutPages]),
      target: "_top",
    };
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
  if (route.startsWith("/rbac/subjects/billing-module/wallets/")) {
    const [, walletId, transactionId] =
      billingPath(pathname).match(
        /\/wallets\/([a-f0-9-]+)(?:\/transactions\/([a-f0-9-]+))?(?:\/|$)/i,
      ) ?? [];
    const args = walletId
      ? "&args=walletId:" +
        walletId +
        (transactionId ? ";transactionId:" + transactionId : "")
      : "";
    return { href: storyHref(hostPages[route]) + args, target: "_top" };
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
