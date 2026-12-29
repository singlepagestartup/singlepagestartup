import type { Service as Subject } from "../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, storeId: string) {
    await this.subject.ecommerceCatalog.assertOwner(actorId, "store", storeId);
    const currencies = await this.subject.modules.billing.currency.find({});
    return currencies.map(({ id, title }) => ({ id, title }));
  }
}
