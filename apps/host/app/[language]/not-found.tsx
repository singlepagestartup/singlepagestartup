import { Component as HostModulePage } from "@sps/host/models/page/frontend/component";
import { language as readRouteLanguage } from "next/root-params";
import { internationalization } from "@sps/shared-configuration";

export default async function NotFoundPage() {
  const requested = await readRouteLanguage();
  const language =
    internationalization.languages.find(({ code }) => code === requested)
      ?.code ?? internationalization.defaultLanguage.code;
  return (
    <HostModulePage
      language={language}
      isServer={true}
      variant="find-by-url"
      url="/404"
      silentNotFound={true}
    >
      {({ data }) => {
        if (!data) {
          return (
            <main className="w-screen h-screen flex items-center justify-center">
              <p className="font-bold text-4xl">
                {language === "ru" ? "Страница не найдена" : "Page not found"}
              </p>
            </main>
          );
        }

        return (
          <HostModulePage
            isServer={true}
            variant={data?.variant as any}
            dataSource="props"
            data={data}
            url="/404"
            language={language}
          />
        );
      }}
    </HostModulePage>
  );
}
