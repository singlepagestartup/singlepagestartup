/** @jest-environment jsdom */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { api } from "@sps/host/models/page/sdk/client";
import type { IModel } from "@sps/host/models/page/sdk/model";
import { Component } from "./ClientComponent";

const mutate = jest.fn();
const refetch = jest.fn();

jest.mock("@sps/host/models/page/sdk/client", () => ({
  api: {
    create: () => ({ mutate }),
    update: () => ({ mutate }),
    findById: ({ id }: { id: string }) => ({ data: id ? page : undefined }),
    previewSeo: jest.fn(),
  },
}));
jest.mock("@sps/host/relations/pages-to-metadata/sdk/client", () => ({
  api: { find: () => ({ data: [] }) },
}));
jest.mock("@sps/host/models/metadata/sdk/client", () => ({
  api: { findById: () => ({ data: undefined }) },
}));
jest.mock("./SeoCover", () => ({ SeoCover: () => <div>Cover</div> }));
jest.mock("@sps/shared-frontend-client-hooks", () => ({
  useGetAdminFormState: () => ({ status: "idle" }),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  useRecordCreation: () => null,
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils/metadata"),
  ...jest.requireActual(
    `${process.cwd()}/libs/shared/utils/src/lib/routes/seo`,
  ),
  randomWordsGenerator: () => "generated-page",
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(" "),
  getFilePreviewUrl: (url: string) => url,
}));
jest.mock("@sps/ui-adapter", () => ({
  FormField: ({ name, label, form }: any) => (
    <label>
      {label}
      <input {...form.register(name)} />
    </label>
  ),
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  ...jest.requireActual("@sps/shared-ui-shadcn/tabs"),
  Button: ({ children, variant, ...props }: any) => (
    <button {...props}>{children}</button>
  ),
  Input: (props: any) => <input {...props} />,
  Textarea: (props: any) => <textarea {...props} />,
  Form: ({ children }: any) => <form>{children}</form>,
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "en" },
    languages: [
      { code: "en", title: "English" },
      { code: "ru", title: "Russian" },
    ],
  },
}));

const initialMetadata = {
  seo: { title: { en: "Old title", ru: "Старый" } },
  custom: { flag: true },
};
const page = {
  id: "41c03a00-f834-4f3e-b327-d3e0f6ab4828",
  slug: "blog-article",
  url: "/blog/[blog.articles.slug]",
  title: "[blog.articles.title]",
  description: "Details description",
  variant: "default",
  metadata: initialMetadata,
} as IModel;

function renderForm(data?: IModel) {
  render(
    <Component
      data={data}
      language="en"
      isServer={false}
      variant="admin-v2-form"
      pagesToMetadata={data ? () => <div>Metadata relations</div> : undefined}
    />,
  );
}
function openTab(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(api.previewSeo)
    .mockReturnValue({ data: undefined, refetch } as any);
});

describe("GIVEN a Page admin-v2 form with localized metadata and a dynamic URL mask", () => {
  it("WHEN a localized preview path is typed one character at a time THEN the raw path remains unchanged and switching language replaces only its prefix", () => {
    renderForm(page);
    openTab("SEO");
    const path = screen.getByLabelText("Preview path") as HTMLInputElement;
    const language = screen.getByLabelText(
      "Content language",
    ) as HTMLSelectElement;
    let typed = "";
    for (const character of "/ru/blog/actual-article") {
      typed += character;
      fireEvent.change(path, { target: { value: path.value + character } });
      expect(path.value).toBe(typed);
    }
    expect(language.value).toBe("ru");
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: typed }),
    );
    fireEvent.change(language, { target: { value: "en" } });
    expect(path.value).toBe("/en/blog/actual-article");
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/en/blog/actual-article" }),
    );
  });

  it("WHEN any preview path contains a query or fragment THEN its raw value is retained and preview is unavailable", () => {
    renderForm(page);
    openTab("SEO");
    const path = screen.getByLabelText("Preview path") as HTMLInputElement;
    const button = screen.getByRole("button", {
      name: "Refresh preview",
    }) as HTMLButtonElement;
    for (const value of [
      "/ru/blog/actual-article?foo=1",
      "/ru/blog/actual-article#heading",
      "/blog/actual-article?foo=1",
      "/blog/actual-article#heading",
    ]) {
      fireEvent.change(path, { target: { value } });
      expect(path.value).toBe(value);
      expect(button.disabled).toBe(true);
      expect(
        screen.getByText(
          "Enter a path beginning with / without query parameters, # or masks.",
        ),
      ).toBeTruthy();
      fireEvent.click(button);
    }
    expect(refetch).not.toHaveBeenCalled();
  });

  it("WHEN the active template directly references localized Page SEO THEN the source identifies the editable Page field", () => {
    jest.mocked(api.previewSeo).mockReturnValue({
      refetch,
      data: {
        metadata: { title: "Old title", description: "Template description" },
        sources: {
          title: "metadata",
          description: "metadata",
          metadata: {
            title: "[host.pages.metadata.seo.title]",
            description: "Template description",
            opengraphImage: "[host.og.image]",
            twitterImage: "https://example.com/social.jpg",
          },
        },
      },
    } as any);
    renderForm(page);
    openTab("SEO");
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    expect(
      screen.getByText("Current source · Page SEO (via template)"),
    ).toBeTruthy();
    expect(
      screen.getByText("Current source · Linked Metadata template"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Advanced settings"));
    expect(screen.getByText("[host.og.image]")).toBeTruthy();
    expect(screen.getByText("https://example.com/social.jpg")).toBeTruthy();
  });

  it("WHEN editing localized Keywords THEN typing retains delimiters, JSON stays synchronized and save preserves the other locale and metadata", async () => {
    const withKeywords = {
      ...initialMetadata,
      seo: {
        ...initialMetadata.seo,
        keywords: { en: ["old"], ru: ["старое"] },
      },
    };
    renderForm({ ...page, metadata: withKeywords });
    openTab("SEO");
    fireEvent.click(screen.getByText("Advanced settings"));
    const keywords = screen.getByLabelText(
      /Keywords \(en\)/,
    ) as HTMLInputElement;
    expect(keywords.value).toBe("old");
    fireEvent.change(keywords, { target: { value: "" } });
    let typed = "";
    for (const character of "first, second,  ") {
      typed += character;
      fireEvent.change(keywords, {
        target: { value: keywords.value + character },
      });
      expect(keywords.value).toBe(typed);
    }
    const json = screen.getByLabelText(
      "All metadata (JSON)",
    ) as HTMLTextAreaElement;
    expect(JSON.parse(json.value)).toEqual({
      ...withKeywords,
      seo: {
        ...withKeywords.seo,
        keywords: { en: ["first", "second"], ru: ["старое"] },
      },
    });
    const language = screen.getByLabelText("Content language");
    fireEvent.change(language, { target: { value: "ru" } });
    expect(
      (screen.getByLabelText(/Keywords \(ru\)/) as HTMLInputElement).value,
    ).toBe("старое");
    fireEvent.change(language, { target: { value: "en" } });
    expect(keywords.value).toBe(typed);
    fireEvent.change(json, {
      target: {
        value: JSON.stringify({
          ...withKeywords,
          seo: {
            ...withKeywords.seo,
            keywords: { en: ["from JSON"], ru: ["старое"] },
          },
        }),
      },
    });
    expect(keywords.value).toBe("from JSON");
    fireEvent.change(keywords, { target: { value: "from JSON, another, " } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            _expectedMetadata: withKeywords,
            metadata: {
              ...withKeywords,
              seo: {
                ...withKeywords.seo,
                keywords: { en: ["from JSON", "another"], ru: ["старое"] },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN a keyword exceeds the schema limit THEN the invalid draft blocks save and can be corrected in the same field", async () => {
    renderForm(page);
    openTab("SEO");
    fireEvent.click(screen.getByText("Advanced settings"));
    const keywords = screen.getByLabelText(
      /Keywords \(en\)/,
    ) as HTMLInputElement;
    fireEvent.change(keywords, { target: { value: "a".repeat(121) } });
    expect(keywords.value.length).toBe(121);
    expect(keywords.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(
        screen.getByText("Correct the metadata in the SEO tab."),
      ).toBeTruthy(),
    );
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.change(keywords, { target: { value: "valid keyword" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: {
              ...initialMetadata,
              seo: {
                ...initialMetadata.seo,
                keywords: { en: ["valid keyword"] },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN SEO text is changed and another tab is opened THEN Save preserves other locale values, arbitrary metadata and the existing mask", async () => {
    renderForm(page);
    expect(screen.queryByLabelText("SEO title", { exact: false })).toBeNull();
    openTab("SEO");
    fireEvent.change(screen.getByLabelText(/SEO title/), {
      target: { value: "New title" },
    });
    fireEvent.change(screen.getByLabelText("Preview path"), {
      target: { value: "/blog/actual-article" },
    });
    expect(api.previewSeo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: "/en/blog/actual-article",
        page: expect.objectContaining({
          id: page.id,
          title: page.title,
          metadata: {
            ...initialMetadata,
            seo: { title: { en: "New title", ru: "Старый" } },
          },
        }),
      }),
    );
    openTab("Relations 1");
    expect(screen.getByText("Metadata relations")).toBeTruthy();
    openTab("SEO");
    expect((screen.getByLabelText(/SEO title/) as HTMLInputElement).value).toBe(
      "New title",
    );
    openTab("Details");
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: page.id,
          data: expect.objectContaining({
            title: page.title,
            _expectedMetadata: initialMetadata,
            metadata: {
              custom: { flag: true },
              seo: { title: { en: "New title", ru: "Старый" } },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN the full JSON is invalid THEN switching tabs keeps the draft and blocks submission until corrected", async () => {
    renderForm(page);
    openTab("SEO");
    fireEvent.click(screen.getByText("Advanced settings"));
    const json = screen.getByLabelText("All metadata (JSON)");
    fireEvent.change(json, { target: { value: "{" } });
    openTab("Details");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(
        screen.getByText("Correct the metadata in the SEO tab."),
      ).toBeTruthy(),
    );
    expect(mutate).not.toHaveBeenCalled();
    openTab("SEO");
    expect(
      (screen.getByLabelText("All metadata (JSON)") as HTMLTextAreaElement)
        .value,
    ).toBe("{");
    const corrected = {
      ...initialMetadata,
      indexing: { requirePublicContent: true },
    };
    fireEvent.change(json, { target: { value: JSON.stringify(corrected) } });
    openTab("Details");
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ metadata: corrected }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN creating a Page THEN SEO accepts local fields before the first save", async () => {
    renderForm();
    openTab("SEO");
    expect(
      screen.getByText(
        "Save the page to see the resolved search and social previews.",
      ),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/SEO title/), {
      target: { value: "First title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: { seo: { title: { en: "First title" } } },
          }),
        }),
        expect.anything(),
      ),
    );
  });

  it("WHEN configuring Open Graph independently THEN a search-based title and explicit description are saved for the selected language", async () => {
    renderForm(page);
    openTab("SEO");
    fireEvent.change(screen.getByLabelText("Content language"), {
      target: { value: "ru" },
    });
    const graph = screen.getByText("Open Graph").parentElement!;
    fireEvent.click(within(graph).getByText("Customize text"));
    fireEvent.change(within(graph).getByLabelText("Title"), {
      target: { value: "search" },
    });
    fireEvent.change(within(graph).getByLabelText("Description"), {
      target: { value: "custom" },
    });
    fireEvent.change(within(graph).getByLabelText("Custom description"), {
      target: { value: "Social description" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            metadata: {
              ...initialMetadata,
              seo: {
                ...initialMetadata.seo,
                openGraph: {
                  title: { ru: null },
                  description: { ru: "Social description" },
                },
              },
            },
          }),
        }),
        expect.anything(),
      ),
    );
  });
});
