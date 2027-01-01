import { Component as File } from "../../index";
import type { IAttachmentFileProps } from "./interface";
import type { Meta, StoryObj } from "@storybook/react";
function Component({ file }: IAttachmentFileProps) {
  return <File variant="chat-attachment" file={file} />;
}
const image = {
  id: "photo",
  mimeType: "image/png",
  name: "Workshop-reference-with-a-long-descriptive-filename.png",
  fileUrl:
    "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-account-mascot-square.png",
};
const document = {
  id: "notes",
  mimeType: "text/plain",
  name: "Notes.txt",
  fileUrl: "data:text/plain;charset=utf-8,Example%20notes",
};
const meta = {
  id: "modules-file-storage-models-file-singlepage-chat-attachment",
  title: "Modules/File-Storage/File/Singlepage/Chat/Attachment",
  component: Component,
  args: { file: image },
  decorators: [
    (Story) => (
      <div className="flex flex-wrap gap-4 [&>*]:w-40">
        <div>
          <Story />
        </div>
        <div>
          <Component file={document} />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
