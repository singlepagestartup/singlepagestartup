import { LegacyRef, ReactNode } from "react";
import { ControllerRenderProps, UseFormReturn } from "react-hook-form";

type TRenderComponent = ReactNode | ((props: any) => ReactNode);

type IUniversalProps = {
  field: ControllerRenderProps<any, string>;
  placeholder?: string;
  label?: string | ReactNode;
  ref?: LegacyRef<HTMLInputElement>;
  form: UseFormReturn<any>;
  disabled?: boolean;
  className?: string;
  name: string;
};

type Option =
  | [value: any]
  | [value: any, title: string]
  | [value: any, title: string, renderFunction: TRenderComponent];

export type TTypedProps =
  | {
      type: "text";
    }
  | {
      type: "email";
      suggestedEmail?: string;
    }
  | {
      type: "password";
    }
  | {
      type: "tiptap";
      emptyValue?: string;
    }
  | {
      type: "textarea";
      rows?: number;
    }
  | {
      type: "file";
      multiple?: boolean;
    }
  | {
      type: "number";
      min?: number;
      max?: number;
      step?: number;
    }
  | {
      type: "range";
      min: number;
      max: number;
      step?: number;
    }
  | {
      type: "date" | "datetime";
    }
  | {
      type: "checkbox";
    }
  | {
      type: "select";
      options: Option[];
      selectContentClassName?: string;
      selectItemClassName?: string;
    }
  | {
      type: "select-with-search";
      options: Option[];
      selectContentClassName?: string;
      selectItemClassName?: string;
      searchValue?: string;
      onSearchValueChange?: (value: string) => void;
      disableClientFilter?: boolean;
      isLoading?: boolean;
    }
  | {
      type: "radio";
      options: Option[];
      radioGroupItemClassName?: string;
      labelClassName?: string;
      itemClassName?: string;
    }
  | {
      type: "toggle-group";
      options: Option[];
      toggleGroupItemClassName?: string;
      labelClassName?: string;
      itemClassName?: string;
    };

export type IComponentProps = IUniversalProps & TTypedProps;
