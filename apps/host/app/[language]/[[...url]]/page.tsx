import type { Metadata } from "next";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { Component as HostModulePage } from "@sps/host/models/page/frontend/component";
import { internationalization } from "@sps/shared-configuration";
import { notFound } from "next/navigation";
import { Component as Admin } from "../../../src/components/admin";

// An empty generateStaticParams would opt this route into static generation
// on first access, where the per-record no-store reads cannot run.
export const revalidate = 3600;
export const dynamicParams = true;

interface IPageProps {
  params: Promise<{ language: string; url?: string[] }>;
}

export async function generateMetadata({
  params,
}: IPageProps): Promise<Metadata> {
  // Next already escapes path delimiters within params; preserve those escapes.
  const { language, url = [] } = await params;
  if (!internationalization.languages.some(({ code }) => code === language))
    notFound();
  const pageSeo = await hostModulePageApi.resolvePageSeo(
    `/${language}${url.length ? "/" + url.join("/") : ""}`,
  );

  return pageSeo.metadata;
}

export default async function Page({ params }: IPageProps) {
  const { language, url = [] } = await params;
  if (!internationalization.languages.some(({ code }) => code === language))
    notFound();
  return (
    <>
      <Admin language={language} isServer={true} />
      <div data-sps-page="" className="isolate">
        <HostModulePage
          isServer={true}
          variant="document"
          url={`/${url.join("/")}`}
          language={language}
        />
      </div>
    </>
  );
}
