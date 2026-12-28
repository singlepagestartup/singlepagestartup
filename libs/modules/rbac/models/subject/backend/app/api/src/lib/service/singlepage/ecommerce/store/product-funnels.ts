import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    input: { storeId: string; productId: string },
  ) {
    await this.subject.storeAccess.access(actorId, input.storeId);
    const modules = this.subject.modules;
    const id =
      await modules.ecommerce.storesToProductsToCrmModuleFunnels.forProduct(
        input,
      );
    if (!id) return [];
    const funnel = await modules.ecommerce.storesToCrmModuleFunnels.get(
      input.storeId,
      id,
    );
    return [{ id: funnel.id, slug: funnel.slug, title: funnel.name }];
  }
}
