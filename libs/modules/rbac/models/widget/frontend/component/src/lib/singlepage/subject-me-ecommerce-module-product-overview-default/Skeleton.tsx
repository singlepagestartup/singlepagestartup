import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
export function Component({ language }: { language: string }) {
  return (
    <EcommerceModuleProduct
      language={language}
      isServer={false}
      variant="loading"
    />
  );
}
