export interface IChatAttachmentFile {
  id: string;
  name: string;
  mimeType?: string;
  fileUrl?: string;
}

export const variant = "chat-attachment";

export interface IAttachmentFileProps {
  variant?: "chat-attachment";
  file: IChatAttachmentFile;
}

type IVariantInputs = NonNullable<IAttachmentFileProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "chat-attachment";
}

export interface IComponentPropsExtended extends IComponentProps {}
