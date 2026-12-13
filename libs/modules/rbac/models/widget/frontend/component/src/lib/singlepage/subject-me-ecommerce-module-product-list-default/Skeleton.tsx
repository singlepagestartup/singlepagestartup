import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
export function Component({ language }: { language: string }) {
  return (
    <div role="status" aria-label="Loading products">
      <div
        aria-hidden="true"
        className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
      >
        {[0, 1, 2].map((id) => (
          <EcommerceModuleProduct
            key={id}
            language={language}
            isServer={false}
            variant="loading"
          />
        ))}
      </div>
    </div>
  );
}
