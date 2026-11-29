"use client";

import { memo } from "react";
import { ChevronRight } from "lucide-react";
import type {
  IAgentServicesCatalog,
  IAgentServicesService,
  TAgentServicesTitle,
} from "@sps/rbac/models/subject/sdk/model";

export function localizedText(
  text: TAgentServicesTitle | undefined,
  language: string,
) {
  return text?.[language] || text?.en || text?.ru;
}

interface IServiceRowProps {
  language: string;
  service: IAgentServicesService;
  onSelect: (productId: string) => void;
}

const ServiceRow = memo(function ServiceRow({
  language,
  service,
  onSelect,
}: IServiceRowProps) {
  const description = localizedText(service.description, language);
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-start gap-3 rounded-lg border border-border bg-card p-3 text-start hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onSelect(service.productId)}
      >
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="text-sm font-semibold">
            {localizedText(service.title, language) || service.slug}
          </span>
          {description && (
            <span className="line-clamp-2 text-sm text-muted-foreground">
              {description}
            </span>
          )}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
        />
      </button>
    </li>
  );
});

interface ICatalogProps {
  language: string;
  catalog: IAgentServicesCatalog;
  onSelect: (productId: string) => void;
}

export function Catalog({ language, catalog, onSelect }: ICatalogProps) {
  const ru = language === "ru";
  const groups = catalog.categories.map((category) => ({
    id: category.id,
    title: localizedText(category.title, language) || category.slug,
    services: catalog.services.filter((service) =>
      service.categoryIds.includes(category.id),
    ),
  }));
  const uncategorized = catalog.services.filter(
    ({ categoryIds }) => categoryIds.length === 0,
  );
  if (uncategorized.length) {
    groups.push({
      id: "uncategorized",
      title: ru ? "Другие услуги" : "Other services",
      services: uncategorized,
    });
  }

  return catalog.services.length ? (
    <div className="grid gap-5">
      {groups.map((group) => (
        <section key={group.id} className="grid gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            {group.title}
          </h3>
          <ul className="grid gap-2">
            {group.services.map((service) => (
              <ServiceRow
                key={service.productId}
                language={language}
                service={service}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">
      {ru
        ? "В каталоге пока нет услуг."
        : "There are no services in the catalog yet."}
    </p>
  );
}
