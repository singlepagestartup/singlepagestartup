import { variant, type IComponentProps } from "./interface";
import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { CatalogPage } from "../shared/CatalogPage";
import { catalogHref } from "../shared/Catalog";

export function Component({ language = "en" }: IComponentProps = {}) {
  const ru = language === "ru";
  return (
    <CatalogPage variant={variant} language={language}>
      <EcommerceModuleWidget
        variant="category-overview-default"
        category={{
          language,
          title: ru ? "Разработка" : "Development",
          subtitle: ru
            ? "Сайты и приложения для вашего проекта."
            : "Websites and applications for your project.",
          backHref: catalogHref("/framework/services"),
        }}
        description={
          <p>
            {ru
              ? "Найдите услугу и сравните доступные предложения."
              : "Search the collection, then open a service to compare prices and options."}
          </p>
        }
      />
    </CatalogPage>
  );
}
