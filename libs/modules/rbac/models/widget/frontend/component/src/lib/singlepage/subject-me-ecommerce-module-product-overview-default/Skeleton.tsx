import { Component as Product } from "@sps/ecommerce/models/product/frontend/component";
export function Component({ language }: { language: string }) {
  return <Product language={language} isServer={false} variant="loading" />;
}
