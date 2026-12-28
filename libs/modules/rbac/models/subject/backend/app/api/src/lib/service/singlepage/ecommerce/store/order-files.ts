import { isReleasedOrderFile } from "@sps/ecommerce/models/order/sdk/model";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async storeOrderArtifact(
    actorId: string,
    storeId: string,
    orderId: string,
    fileId: string,
  ) {
    await this.subject.storeOrderAccess.read(actorId, storeId, orderId);
    const work =
      await this.subject.modules.ecommerce.order.work.findByOrder(orderId);
    const file = await this.readOrderArtifact(
      work?.storeId === storeId && work.orderId === orderId ? work : null,
      fileId,
    );
    await this.subject.storeOrderAccess.read(actorId, storeId, orderId);
    return file;
  }

  async readOrderArtifact(
    work: Awaited<ReturnType<Subject["storeTaskThread"]["taskOrderWork"]>>,
    reference: string,
  ) {
    const preview = work?.files.find(
      (file) => file.previewFileId === reference,
    );
    const isDelivered = work?.files.some(
      (file) =>
        file.originalFileId === reference && isReleasedOrderFile(work, file),
    );
    if (!preview && !isDelivered) {
      throw new Error("Not Found error. The order result file is unavailable");
    }
    const file =
      await this.subject.modules.fileStorage.file.privateContent.findById({
        id: preview?.previewFileId ?? reference,
      });
    if (!file) {
      throw new Error("Not Found error. The order result file is unavailable");
    }
    return file;
  }
}
