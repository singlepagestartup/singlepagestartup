import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";

export function Component({ language }: { language: string }) {
  return (
    <div role="status" aria-label="Loading deposit offers">
      <div aria-hidden="true" className="grid gap-6 lg:grid-cols-2">
        {[0].map((id) => (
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
