import { UseFormReturn } from "react-hook-form";
import { TTypedProps } from "../input/interface";

type TUniversalProps = {
  "data-module"?: string;
  "data-model"?: string;
  "data-relation"?: string;
  "data-id"?: string;
  "data-variant"?: string;
  ui: "shadcn" | "sps";
  label?: string | React.ReactNode;
  name: string;
  placeholder?: string;
  form: UseFormReturn<any>;
  className?: string;
  inputClassName?: string;
  labelClassName?: string;
  labelContainerClassName?: string;
  messageClassName?: string;
  disabled?: boolean;
  required?: boolean | string;
  children?: React.ReactNode;
};

export type IComponentProps = TUniversalProps & TTypedProps;
