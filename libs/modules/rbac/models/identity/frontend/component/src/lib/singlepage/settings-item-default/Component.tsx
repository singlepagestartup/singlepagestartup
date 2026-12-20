import { cn } from "@sps/shared-frontend-client-utils";
import { Badge } from "@sps/shared-ui-shadcn";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  language,
  className,
  actions,
  variant,
}: IComponentPropsExtended) {
  const providerName =
    data.provider === "email_and_password"
      ? language === "ru"
        ? "Почта и пароль"
        : "Email and password"
      : data.provider === "oauth_google"
        ? "Google"
        : data.provider === "ethereum_virtual_machine"
          ? "EVM"
          : data.provider;
  return (
    <div
      data-module="rbac"
      data-model="identity"
      data-id={data.id}
      data-variant={variant}
      className={cn(
        "grid min-w-0 items-center gap-3 md:grid-cols-[auto_1fr_auto]",
        className,
      )}
    >
      <Badge className="w-fit" variant="outline">
        {providerName}
      </Badge>
      <p className="min-w-0 break-all text-sm font-medium">{data.email}</p>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
