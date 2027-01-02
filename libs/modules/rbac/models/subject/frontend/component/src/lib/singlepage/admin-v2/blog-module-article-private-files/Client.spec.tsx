/** @jest-environment jsdom */
/**
 * BDD Suite: Private article attachments.
 * Given: a saved article and a selected role.
 * When: an administrator uploads a file or changes the role's access.
 * Then: the change applies to the selected file and a denied refresh clears its name.
 */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { UseFormReturn } from "react-hook-form";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-module-article-private-files";

const read = jest.fn();
const change = jest.fn();
const grant = jest.fn();
const revoke = jest.fn();
const articleId = "lesson";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    blogModuleArticleFindByIdPrivateFileFind: (props: unknown) => read(props),
    blogModuleArticleFindByIdPrivateFileCreate: () => ({ mutateAsync: change }),
    blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate: () => ({
      mutateAsync: grant,
    }),
    blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete: () => ({
      mutateAsync: revoke,
    }),
  },
}));

jest.mock("@sps/rbac/models/role/frontend/component", () => ({
  Component: ({
    form,
    renderField,
  }: {
    form: UseFormReturn<{ roleId: string }>;
    renderField?: string;
  }) => (
    <select
      data-render-field={renderField}
      aria-label="Role"
      {...form.register("roleId")}
    >
      <option value="">Select</option>
      <option value="learner">Learner</option>
      <option value="teacher">Teacher</option>
    </select>
  ),
}));

import { Client } from "./client";
import { variant } from "./interface";

const files: IArticlePrivateFiles = {
  files: [
    {
      id: "video",
      name: "Video.webm",
      mimeType: "video/webm",
      orderIndex: 2,
      roles: [{ id: "learner", title: "Learner", methods: ["GET", "HEAD"] }],
    },
    {
      id: "guide",
      name: "Guide.pdf",
      mimeType: "application/pdf",
      orderIndex: 8,
      roles: [],
    },
  ],
};

function openFiles(language = "en") {
  const submit = jest.fn((event) => event.preventDefault());
  const view = render(
    <form onSubmit={submit}>
      <Client
        isServer={false}
        language={language}
        variant={variant}
        blogModuleArticleId={articleId}
      />
    </form>,
  );
  return { ...view, submit };
}

beforeEach(() => {
  read.mockReset().mockReturnValue({ data: files, isPending: false });
  for (const send of [change, grant, revoke])
    send.mockReset().mockResolvedValue(files);
});

it("uploads to the saved article with the selected role and without submitting the article form", async () => {
  const { submit } = openFiles("ru");
  expect(read).toHaveBeenCalledWith({ articleId });
  const upload = screen.getByRole<HTMLButtonElement>("button", {
    name: "Загрузить и выдать доступ",
  });
  expect(upload.disabled).toBe(true);

  const file = new File(["video"], "Lesson.webm", { type: "video/webm" });
  fireEvent.change(screen.getByLabelText("Файл для приватной загрузки"), {
    target: { files: [file] },
  });
  expect(upload.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "teacher" },
  });
  expect(upload.disabled).toBe(false);
  fireEvent.click(upload);

  await waitFor(() =>
    expect(change).toHaveBeenCalledWith({
      articleId,
      file,
      data: { roleId: "teacher", orderIndex: 9 },
    }),
  );
  expect(
    (
      await screen.findByRole<HTMLButtonElement>("button", {
        name: "Загрузить и выдать доступ",
      })
    ).disabled,
  ).toBe(true);
  expect(submit).not.toHaveBeenCalled();
});

it("grants and revokes access on the selected file and role", async () => {
  openFiles();
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "teacher" },
  });
  const guide = screen
    .getByRole("heading", { name: "Guide.pdf" })
    .closest("li")!;
  fireEvent.click(
    within(guide).getByRole("button", {
      name: "Grant access to selected role",
    }),
  );
  await waitFor(() =>
    expect(grant).toHaveBeenCalledWith({
      articleId,
      fileId: "guide",
      roleId: "teacher",
    }),
  );

  fireEvent.click(
    screen.getByRole("button", { name: "Revoke access — Learner" }),
  );
  await waitFor(() =>
    expect(revoke).toHaveBeenCalledWith({
      articleId,
      fileId: "video",
      roleId: "learner",
    }),
  );
});

it("clears file names when a refresh denies access", () => {
  read.mockReturnValue({
    data: files,
    isPending: false,
    error: Object.assign(new Error("Forbidden"), { status: 403 }),
  });
  openFiles();
  expect(screen.queryByText("Video.webm")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(
    "Couldn’t load private files.",
  );
});

it("reports an oversized multipart upload using the SDK response status", async () => {
  change.mockRejectedValueOnce(
    Object.assign(new Error("Too large"), { status: 413 }),
  );
  openFiles();
  fireEvent.change(screen.getByLabelText("Role"), {
    target: { value: "learner" },
  });
  fireEvent.change(screen.getByLabelText("File to upload privately"), {
    target: { files: [new File(["large"], "lesson.webm")] },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Upload and grant access" }),
  );
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The file exceeds the upload limit.",
  );
});
