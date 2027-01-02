import { moneyPaths } from "./routes";
import { resolveFrameworkLink } from "./navigation";

export const settingsPaths = {
  profile: "/rbac/subjects/settings",
  "sign-in": "/rbac/subjects/settings/sign-in",
  data: "/rbac/subjects/settings/privacy",
} as const;

const sections = [
  ["profile", settingsPaths.profile, "Профиль", "Profile"],
  ["sign-in", settingsPaths["sign-in"], "Способы входа", "Sign-in methods"],
  ["wallets", moneyPaths.list, "Деньги", "Money"],
  ["orders", "/rbac/subjects/orders", "Заказы", "Orders"],
  [
    "privacy",
    settingsPaths.data,
    "Данные и конфиденциальность",
    "Data and privacy",
  ],
] as const;

// Studio projections of the Host layout, its widget and its external RBAC widget.
export const profileLayout = {
  layoutId: "profile",
  layoutsToWidgets: [
    {
      layoutId: "profile",
      widgetId: "profile-menu",
      variant: "profile-navigation",
      orderIndex: 0,
    },
  ],
  widgetsToExternalWidgets: [
    {
      widgetId: "profile-menu",
      externalWidgetId: "current-user-menu",
      externalVariant: "subject-me-profile-navigation",
    },
  ],
} as const;

export function profileNavigation(root: string, language: "ru" | "en") {
  const current =
    sections.find(([, route]) => root === route) ??
    sections.find(([, route]) => root.startsWith(route + "/"));
  if (!current) return;
  const items = sections.map(([icon, route, ru, en]) => {
    const resolved = resolveFrameworkLink(route);
    const href = typeof resolved === "string" ? resolved : resolved.href;
    return {
      icon,
      path: route,
      label: language === "en" ? en : ru,
      href: href + "&args=language:" + language,
    };
  });
  return { activePath: current[1], items };
}
