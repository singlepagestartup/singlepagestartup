import { variant, type IComponentProps } from "./interface";
import { Choice } from "../../../../shared/select";

import { sections, prefix, type StoreSection } from "../../shared/sections";
function story(section: StoreSection) {
  if (section === "wallets")
    return prefix + "crm-module-store-workspace--company";
  return prefix + "crm-module-store-workspace--" + section;
}

export function Component({
  language,
  title,
  storeId,
  section,
  onNavigate,
  children,
}: IComponentProps) {
  const en = language === "en";
  function rememberCompany() {
    if (!storeId || !/^company-[0-9]+$/.test(storeId)) return;
    try {
      sessionStorage.setItem("studio.store." + storeId, title);
    } catch {
      /* Storage is optional in Storybook. */
    }
  }
  function destination(target: StoreSection) {
    const args: string[] = [];
    args.push("language:" + language);
    if (
      storeId &&
      storeId !== "forma" &&
      /^(prisma|company-[0-9]+)$/.test(storeId)
    ) {
      args.push("storeId:" + storeId);
      if (target === "wallets") args.push("empty:true");
    }

    return (
      story(target) +
      (args.length ? "&args=" + encodeURIComponent(args.join(";")) : "")
    );
  }

  const label = en ? "Store sections" : "Разделы магазина";
  return (
    <header
      data-module="ecommerce"
      data-model="store"
      data-variant={variant}
      data-ds-block="ecommerce.store.store-header"
      data-id={storeId}
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-6 sm:py-8">
        <h1
          tabIndex={-1}
          className="text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere] focus:outline-none"
        >
          {title}
        </h1>
      </div>
      <nav aria-label={label} className="border-t border-border">
        <div className="hidden flex-wrap gap-x-5 px-6 md:flex">
          {sections.map(([key, ru, english, Icon]) => (
            <a
              key={key}
              href={destination(key)}
              target="_top"
              aria-current={section === key ? "page" : undefined}
              onClick={(event) => {
                if (key === "wallets") rememberCompany();
                if (
                  !onNavigate ||
                  key === "wallets" ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                onNavigate(key);
              }}
              className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-1 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              <Icon aria-hidden size={16} />
              {en ? english : ru}
            </a>
          ))}
        </div>
        <div className="px-5 py-3 md:hidden">
          <Choice
            search
            label={label}
            hideLabel
            en={en}
            value={section}
            options={sections.map(([key, ru, english]) => [
              key,
              en ? english : ru,
            ])}
            onChange={(value) => {
              const key = sections.find((row) => row[0] === value)?.[0];
              if (!key) return;
              if (onNavigate && key !== "wallets") onNavigate(key);
              else {
                if (key === "wallets") rememberCompany();
                window.open(destination(key), "_top");
              }
            }}
          />
        </div>
      </nav>
      {children}
    </header>
  );
}
