import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { resolveFrameworkLink } from "../framework/navigation";
function href(path: string) {
  const target = resolveFrameworkLink(path);
  return typeof target === "string" ? target : target.href;
}
export function Projects({ language }: { language: "ru" | "en" }) {
  const ru = language === "ru";
  const media =
    "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-";
  const services = [
    {
      slug: "framework-landing",
      category: "design",
      label: ru ? "Дизайн" : "Design",
      title: ru ? "Лендинг" : "Landing page",
      image: media + "business-conversation-square.png",
      shortDescription: ru
        ? "Лендинг на SPS с разработкой при помощи нейросети. Стоимость услуги — 100 USD."
        : "An AI-assisted landing page built on SPS. The service costs 100 USD.",
    },
    {
      slug: "framework-startup",
      category: "web-development",
      label: ru ? "Разработка" : "Development",
      title: ru ? "Разработка стартапа" : "Startup development",
      image: media + "work-in-motion-square.png",
      shortDescription: ru
        ? "Стартап на базе SPS. Разработка — от 2000 USD; итоговый состав работ согласуется отдельно."
        : "A startup built on SPS. Development starts at 2,000 USD. The final scope is agreed separately.",
    },
  ];
  return (
    <div className="pb-12">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <EcommerceModuleWidget
          variant="product-find-card"
          embedded
          compact
          title={ru ? "Разработка проектов" : "Project development"}
          description={
            <>
              <p className="text-sm text-muted-foreground">
                {ru
                  ? "Разрабатывайте на Code Framework."
                  : "Build on Code Framework."}
              </p>
              <p className="leading-6 text-muted-foreground">
                {ru
                  ? "Начните с посадочной страницы для своего предложения или разработайте первый продукт на SinglePageStartup. Откройте услугу, чтобы выбрать валюту и проверить заказ."
                  : "Start with a landing page for your offer or build your first product on SinglePageStartup. Open a service to choose a currency and review your order."}
              </p>
            </>
          }
          categories={[]}
          products={services.map((service) => ({
            language,
            id: service.slug,
            slug: service.slug,
            title: service.title,
            href: href("/ecommerce/products/" + service.slug),
            image: service.image,
            available: false,
            category: service.label,
            categories: [
              {
                id: service.category,
                label: service.label,
                href: href("/ecommerce/categories/" + service.category),
              },
            ],
            shortDescription: service.shortDescription,
            subtitle: "",
            priceLabel: "",
            techStack: [],
            className:
              "rounded-3xl [&>a]:mx-3 [&>a]:mt-3 [&>a]:aspect-[4/3] [&>a]:rounded-2xl",
          }))}
        />
      </div>
      <EcommerceModuleWidget
        variant="category-find-card"
        title={ru ? "Категории товаров" : "Product categories"}
        description={
          <p className="text-muted-foreground">
            {ru
              ? "Выберите категорию услуг разработки."
              : "Choose a development service category."}
          </p>
        }
        categories={services.map((service) => ({
          language,
          id: service.category,
          slug: service.category,
          image: service.image,
          imageAlt: "",
          title: service.label,
          subtitle: "",
          count: 1,
          href: href("/ecommerce/categories/" + service.category),
        }))}
      />
    </div>
  );
}
