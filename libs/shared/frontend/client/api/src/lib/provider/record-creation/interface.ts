import type { ReactNode } from "react";

export interface IRecordCreationProps {
  route?: string;
  defaultPublicRead?: boolean;
  children: ReactNode;
}

export interface IRecordCreation {
  route: string;
  publicRead: boolean;
  setPublicRead: (value: boolean) => void;
}
