import { renderToStaticMarkup } from "react-dom/server";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";
import { ImageConfigContext } from "next/dist/shared/lib/image-config-context.shared-runtime";
import { Component } from "./Component";
import type { IModel } from "./interface";
import { ProtectedMediaProvider } from "../authenticated-content/context";

jest.mock("@sps/shared-utils", () => ({ NEXT_PUBLIC_API_SERVICE_URL: "" }));
jest.mock("@sps/shared-frontend-client-api", () => ({}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: Array<string | undefined>) =>
    values.filter(Boolean).join(" "),
}));
jest.mock("../authenticated-content", () => ({
  Component: () => <span data-protected-media="true" />,
}));

const file = {
  id: "file-id",
  file: "/files/cover.png",
  mimeType: "image/png",
  extension: "png",
  updatedAt: new Date(0),
  createdAt: new Date(0),
  adminTitle: "Hero illustration",
  alt: { en: "Hero illustration", ru: "Иллюстрация на главной" },
  title: { en: "Illustrated cover", ru: "Обложка" },
  width: 640,
  height: 480,
  variant: "default",
  containerClassName: null,
  className: null,
  slug: "cover",
  size: 128,
} satisfies IModel;

it("renders fetch priority and loading on the selected public image in SSR", () => {
  const html = renderToStaticMarkup(
    <ImageConfigContext.Provider
      value={{ ...imageConfigDefault, unoptimized: true }}
    >
      <Component
        data={file}
        variant="default"
        language="en"
        isServer
        prioritizeImage
      />
      <Component data={file} variant="default" language="ru" isServer />
      <Component
        data={{ ...file, alt: { ...file.alt, en: "" } }}
        variant="default"
        language="en"
        isServer
      />
    </ImageConfigContext.Provider>,
  );

  const [selectedImage, ordinaryImage, decorativeImage] =
    html.match(/<img\b[^>]*>/g) ?? [];
  expect(selectedImage).toContain('alt="Hero illustration"');
  expect(selectedImage).toContain('title="Illustrated cover"');
  expect(selectedImage).toContain('loading="eager"');
  expect(selectedImage).toContain('fetchPriority="high"');
  expect(ordinaryImage).toContain('alt="Иллюстрация на главной"');
  expect(ordinaryImage).toContain('title="Обложка"');
  expect(ordinaryImage).toContain('loading="lazy"');
  expect(ordinaryImage).not.toMatch(/fetchpriority=/i);
  expect(decorativeImage).toContain('alt=""');
  expect(decorativeImage).not.toContain("title=");
});

it("keeps protected and non-image media out of the public image path", () => {
  const html = renderToStaticMarkup(
    <>
      <ProtectedMediaProvider scopeKey="subject-id">
        <Component
          data={file}
          variant="default"
          language="en"
          isServer
          prioritizeImage
        />
      </ProtectedMediaProvider>
      <Component
        data={{
          ...file,
          file: "/files/info.pdf",
          mimeType: "application/pdf",
          extension: "pdf",
        }}
        variant="default"
        language="en"
        isServer
        prioritizeImage
      />
    </>,
  );

  expect(html).toContain('data-protected-media="true"');
  expect(html).toContain('href="/public/files/info.pdf"');
  expect(html).toContain('title="Illustrated cover"');
  expect(html).toContain(">Illustrated cover</span>");
  expect(html).not.toMatch(/<img\b|\bloading=|\bfetchpriority=/i);
});
