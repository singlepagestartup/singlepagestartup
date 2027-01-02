/** @jest-environment jsdom */
/**
 * BDD Suite: Publication drafts.
 * Given an editor with a publication draft containing a public photo and protected files
 * When the editor opens the preview and switches audiences
 * Then the registered article and material views show current draft content and
 * remove the protected media when the preview represents a guest.
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import type { ISectionDraft } from "./Fields";
import {
  PublicationPreview,
  type TPreviewAudience,
} from "./PublicationPreview";

const mockDownload = jest.fn();
jest.mock("server-only", () => ({}));
jest.mock("client-only", () => ({}));
jest.mock("next/font/local", () => ({
  __esModule: true,
  default: () => ({ className: "" }),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { privateMediaDownload: (...args: unknown[]) => mockDownload(...args) },
  privateMediaPath: ([, id]: string[]) => `/api/private-media/files/${id}`,
}));

const saved: IPublicationFile[] = [
  { id: "stored", name: "saved.webm", mimeType: "video/webm", orderIndex: 0 },
  { id: "notes", name: "notes.txt", mimeType: "text/plain", orderIndex: 1 },
  {
    id: "unused",
    name: "removed.txt",
    mimeType: "text/plain",
    orderIndex: 2,
    purpose: "material",
  },
];
const selected = [
  {
    id: "selected",
    purpose: "material" as const,
    file: new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], "new.webm", {
      type: "video/webm",
    }),
  },
];
const widgets: ISectionDraft[] = [
  {
    protected: true,
    draftId: "section-stored",
    orderIndex: 0,
    title: { en: "Saved material", ru: "" },
    description: { en: "Unsaved protected text", ru: "" },
    material: { kind: "media", items: [{ fileStorageModuleFileId: "stored" }] },
  },
  {
    protected: true,
    draftId: "section-local",
    orderIndex: 1,
    title: { en: "New material", ru: "" },
    description: { en: "", ru: "" },
    material: {
      kind: "media",
      items: [{ fileStorageModuleFileId: "selected" }],
    },
  },
];
const photo = "draft:2e0d0931-4a2a-410d-9eb3-150687afdfed";
const fields = {
  title: { en: "Unsaved title" },
  description: {
    en: JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Public introduction" }],
        },
        { type: "image", attrs: { src: photo, alt: "Draft photo" } },
      ],
    }),
  },
  subtitle: { en: "" },
};

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
beforeEach(() => {
  URL.createObjectURL = jest.fn(() => `blob:${window.location.origin}/video`);
  URL.revokeObjectURL = jest.fn();
  mockDownload.mockClear();
});
afterEach(() => {
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it("previews draft text and files only for the selected audience", async () => {
  const preview = (audience: TPreviewAudience) => (
    <PublicationPreview
      author="Editor"
      access="private"
      fields={fields}
      widgets={widgets}
      saved={saved}
      selected={selected}
      audience={audience}
      locale="en"
      resolvePhotoSrc={(src) =>
        src === photo ? `blob:${window.location.origin}/photo` : undefined
      }
    />
  );
  const { container, rerender } = render(preview("reader"));
  expect(container.querySelector("article[data-id]")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Unsaved title" })).toBeVisible();
  expect(screen.getByText("Public introduction")).toBeVisible();
  expect(screen.getByAltText("Draft photo")).toHaveAttribute(
    "src",
    `blob:${window.location.origin}/photo`,
  );
  expect(screen.getByText("Unsaved protected text")).toBeVisible();
  expect(
    container.querySelector("video[aria-label='saved.webm']"),
  ).toHaveAttribute("src", "/api/private-media/files/stored");
  expect(
    container.querySelector("video[aria-label='saved.webm']"),
  ).toHaveAttribute("controlslist", "nodownload");
  await waitFor(() => {
    expect(
      container.querySelector("video[aria-label='new.webm']"),
    ).toHaveAttribute("src", `blob:${window.location.origin}/video`);
  });
  expect(screen.getByText("notes.txt")).toBeVisible();
  expect(screen.queryByText("removed.txt")).not.toBeInTheDocument();
  expect(mockDownload).not.toHaveBeenCalled();

  rerender(preview("guest"));
  expect(screen.getByRole("heading", { name: "Unsaved title" })).toBeVisible();
  expect(screen.queryByText("Unsaved protected text")).not.toBeInTheDocument();
  expect(screen.queryByText("notes.txt")).not.toBeInTheDocument();
  expect(container.querySelector("video")).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith(
    `blob:${window.location.origin}/video`,
  );
  expect(mockDownload).not.toHaveBeenCalled();
});
