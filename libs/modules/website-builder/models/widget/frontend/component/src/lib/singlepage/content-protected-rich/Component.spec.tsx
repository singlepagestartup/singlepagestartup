/** @jest-environment jsdom */
/**
 * BDD Suite: Protected publication sections.
 * Given: slides and text cards with localized content and supplied media.
 * When: an author previews a section or a reader opens it.
 * Then: both views use the same translations and media and omit unsafe links.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { PublicationSection } from "./Component";

jest.mock("@sps/shared-ui-shadcn", () => ({
  TipTap: ({ value }: { value: string }) => <p>{value}</p>,
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(" "),
}));

describe("Publication section", () => {
  it("only identifies the section as a widget when it has a saved record", () => {
    const { container, rerender } = render(
      <PublicationSection title="Draft" language="en" preview />,
    );
    expect(container.querySelector("[data-model]")).toBeNull();
    rerender(
      <PublicationSection id="saved-widget" title="Published" language="en" />,
    );
    expect(
      container.querySelector(
        '[data-module="website-builder"][data-model="widget"][data-variant="content-protected-rich"]',
      ),
    ).toHaveAttribute("data-id", "saved-widget");
  });

  it("keeps a legacy subtitle on the first photo only and uses the selected language on subsequent photos", () => {
    render(
      <PublicationSection
        language="ru"
        subtitle="Утро"
        material={{
          kind: "media",
          items: [
            { fileStorageModuleFileId: "morning" },
            {
              fileStorageModuleFileId: "evening",
              description: { ru: "Вечер", en: "Evening" },
            },
            { fileStorageModuleFileId: "night" },
          ],
        }}
        media={{
          morning: <span>1</span>,
          evening: <span>2</span>,
          night: <span>3</span>,
        }}
      />,
    );
    const photos = screen.getAllByRole("figure");
    expect(
      photos.map((photo) => photo.querySelector("figcaption")?.textContent),
    ).toEqual(["Утро", "Вечер", undefined]);
  });

  it("shows a photo carousel when stored slides have empty localized fields", () => {
    render(
      <PublicationSection
        id="gallery"
        language="en"
        material={{
          kind: "slider",
          items: [
            { title: {}, description: {}, fileStorageModuleFileId: "one" },
            {
              title: { en: "" },
              description: {},
              fileStorageModuleFileId: "two",
            },
          ],
        }}
        media={{
          one: <span>First image</span>,
          two: <span>Second image</span>,
        }}
      />,
    );
    expect(
      screen.getByRole("group", { name: "Slide 1 of 2" }),
    ).toHaveTextContent("First image");
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(
      screen.getByRole("group", { name: "Slide 2 of 2" }),
    ).toHaveTextContent("Second image");
  });

  it("uses the same slides, fallback translations and supplied media in preview and reader", () => {
    const props = {
      language: "ru",
      media: { photo: <span>Фото</span>, other: <span>Чужое фото</span> },
      material: {
        kind: "slider" as const,
        items: [
          { title: { en: "First" }, fileStorageModuleFileId: "photo" },
          {
            title: { ru: "Второй" },
            buttons: [
              { title: { ru: "Документ" }, url: "https://example.org/doc" },
            ],
          },
        ],
      },
    };
    const { rerender } = render(<PublicationSection {...props} preview />);
    expect(screen.getByText("Фото")).toBeVisible();
    expect(screen.getByText("First")).toBeVisible();
    expect(screen.queryByText("Чужое фото")).not.toBeInTheDocument();
    const previous = screen.getByRole("button", { name: "Предыдущий слайд" });
    const next = screen.getByRole("button", { name: "Следующий слайд" });
    expect(previous).toBeDisabled();
    fireEvent.click(next);
    expect(screen.getByText("Второй")).toBeVisible();
    expect(screen.getByText("Документ")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(next).toBeDisabled();
    rerender(<PublicationSection {...props} />);
    expect(screen.getByRole("link", { name: "Документ" })).toHaveAttribute(
      "href",
      "https://example.org/doc",
    );
    fireEvent.click(previous);
    expect(screen.getByText("Фото")).toBeVisible();
    expect(screen.queryByText("Второй")).not.toBeInTheDocument();
  });
  it("renders cards as text and never invents media URLs or unsafe links", () => {
    const { container, rerender } = render(
      <PublicationSection
        language="ru"
        material={{
          kind: "features",
          items: [
            {
              title: { ru: "<br />" },
              url: "javascript:void(0)",
              fileStorageModuleFileId: "missing",
            },
            { description: { en: "Second" } },
          ],
        }}
      />,
    );
    expect(screen.getByText("<br />")).toBeVisible();
    expect(screen.getByText("Second")).toBeVisible();
    expect(screen.getByText("Файл недоступен")).toBeVisible();
    expect(container.querySelector("br,img,a")).toBeNull();
    rerender(
      <PublicationSection
        language="en"
        media={{ id: <span>Media</span> }}
        material={{ kind: "media", items: [{ fileStorageModuleFileId: "id" }] }}
      />,
    );
    expect(screen.getByText("Media")).toBeVisible();
    rerender(
      <PublicationSection
        language="en"
        material={{
          kind: "logotype",
          items: [{ title: { en: "Logo" }, url: "/about" }],
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Logo" })).toHaveAttribute(
      "href",
      "/about",
    );
    rerender(
      <PublicationSection
        language="en"
        material={{
          kind: "buttons",
          items: [{ title: { en: "Example" }, url: "//example.org" }],
        }}
      />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
