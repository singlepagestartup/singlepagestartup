import { ReactNode } from "react";

export interface ISpsComponentBase {
  language: string;
  isServer: boolean;
  skeleton?: ReactNode;
  className?: string;
}
