"use client";

import { lazy, type ReactNode } from "react";
import type { IEndpointProps } from "./interface";

export function modelForm<P extends object>(
  load: () => Promise<{ Component: (props: P) => ReactNode }>,
) {
  return lazy(async () => {
    const { Component } = await load();
    return {
      default: function ModelForm({ id, language }: IEndpointProps) {
        // The owning form loads the complete record through its findById reader.
        const props = {
          variant: "admin-v2-form",
          isServer: false,
          language,
          data: { id },
        };
        return <Component {...(props as unknown as P)} />;
      },
    };
  });
}
