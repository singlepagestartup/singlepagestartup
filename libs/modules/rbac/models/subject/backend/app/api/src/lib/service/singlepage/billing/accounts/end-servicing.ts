import { AccountOperation, type IWalletScope } from "./operation";

export abstract class EndServicing extends AccountOperation {
  protected end(
    actorId: string,
    input: IWalletScope & { assignmentId: string },
  ) {
    const { walletId, storeId, assignmentId } = input;
    return this.lock(
      actorId,
      [walletId],
      storeId ? [storeId] : [],
      async () => {
        await this.check(actorId, input);
        const [row] = await this.assignments.current({
          walletId,
          role: "servicing",
        });
        if (!row || row.id !== assignmentId) {
          throw new Error("Permission error. Servicing assignment unavailable");
        }
        await this.assignments.endAssignment({ id: assignmentId });
        return { id: assignmentId };
      },
    );
  }
}
