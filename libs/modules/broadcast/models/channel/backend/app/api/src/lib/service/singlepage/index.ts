import { createModule } from "../module";
import { createModules } from "@sps/broadcast/backend/app/api/src/lib/modules";
import { Service as DeliveryQueue } from "../startup/delivery-queue";
import { DeliveryRepository } from "../../repository/delivery";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import { Table } from "@sps/broadcast/models/channel/backend/repository/database";
import { Repository } from "../../repository";
import { ChannelDI } from "../../di";

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  readonly queue: DeliveryQueue;
  declare repository: Repository;

  pushMessage(data: {
    slug: string;
    payload: string;
    deduplicate?: boolean;
    [key: string]: unknown;
  }) {
    const { deduplicate, ...message } = data;
    return this.repository.withPushLock(data.slug, async () => {
      const [existing] = await this.find({
        params: {
          filters: {
            and: [{ column: "slug", method: "eq", value: data.slug }],
          },
          limit: 1,
        },
      });
      const channel =
        existing ??
        (await this.create({ data: { title: data.slug, slug: data.slug } }));
      if (deduplicate === true) {
        const link = await this.deliveryRepository.liveRegistration(
          channel.id,
          data.payload,
        );
        if (link) {
          const message = await this.module.message.findById(link);
          if (message) return message;
        }
      }
      const created = await this.module.message.create({ data: message });
      await this.module.channelsToMessages.create({
        data: { channelId: channel.id, messageId: created.id },
      });
      return created;
    });
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(ChannelDI.IDeliveryRepository)
    private readonly deliveryRepository: DeliveryRepository,
  ) {
    super(repository);
    this.queue = new DeliveryQueue(deliveryRepository);
  }
  findMessages(props: FindServiceProps) {
    return this.deliveryRepository.find(props);
  }

  transientChannelMessages(channelId: string) {
    return this.deliveryRepository.transientChannelMessages(channelId);
  }

  async deleteExpired() {
    await this.module.message.deleteExpired();
    let orphans = await this.deliveryRepository.deleteOrphanedDeliveries(100);
    while (orphans.length === 100) {
      orphans = await this.deliveryRepository.deleteOrphanedDeliveries(100);
    }
  }
}
