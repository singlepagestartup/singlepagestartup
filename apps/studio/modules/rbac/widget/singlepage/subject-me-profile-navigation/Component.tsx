import {
  UserRound,
  KeyRound,
  Wallet,
  Package,
  ShieldCheck,
} from "lucide-react";
import { variant, type IComponentProps } from "./interface";
const icons = {
  profile: UserRound,
  "sign-in": KeyRound,
  wallets: Wallet,
  orders: Package,
  privacy: ShieldCheck,
};
export function Component({
  activePath,
  id,
  language = "ru",
  items = [],
}: IComponentProps) {
  return (
    <nav
      data-module="rbac"
      data-model="widget"
      data-id={id}
      data-variant={variant}
      data-ds-block="rbac.widget.subject-me-profile-navigation"
      aria-label={language === "en" ? "Account navigation" : "Разделы профиля"}
      className="grid min-w-0 grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-2 text-sm sm:grid-cols-3 lg:grid-cols-1 lg:p-3"
    >
      {items.map(({ icon, label, href, path }) => {
        const Icon = icons[icon];
        return (
          <a
            key={path}
            href={href}
            target="_top"
            aria-current={path === activePath ? "page" : undefined}
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-2 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground sm:gap-3 sm:px-3 sm:text-sm"
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
          </a>
        );
      })}
    </nav>
  );
}
