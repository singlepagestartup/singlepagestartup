"use client";
import "client-only";

import AuthenticationMe from "../../../../authentication/me-default/client";
import type { IApiComponentProps as IComponentProps } from "./interface";
import { Component as ChildComponent } from "./Component";

export default function Client(props: IComponentProps) {
  return (
    <AuthenticationMe
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
      apiProps={props.apiProps}
      skeleton={props.skeleton}
      waitForAuthenticationInit
      fallback={
        <p role="alert" className="text-sm text-muted-foreground">
          {props.language === "ru"
            ? "Не удалось загрузить корзину. Обновите страницу."
            : "Could not load the cart. Refresh the page."}
        </p>
      }
    >
      {({ data }) =>
        data ? <ChildComponent {...props} isServer={false} data={data} /> : null
      }
    </AuthenticationMe>
  );
}
