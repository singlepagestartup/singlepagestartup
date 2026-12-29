import {
  connectAgentProvider,
  useOfflineInputCount,
} from "../../../test-utils/agent-provider";
import { randomUUID } from "node:crypto";
import { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service/singlepage";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { OPEN_AI_IMAGE_WORK_MODEL } from "@sps/shared-third-parties";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import {
  expectWorkPayment,
  workAccounts,
} from "../../../test-utils/work-accounts";
import { loadScenarioEnv } from "../../issue-154/test-utils/env";

loadScenarioEnv();
const saved = {
  FILE_STORAGE_PRIVATE_DIRECTORY: process.env.FILE_STORAGE_PRIVATE_DIRECTORY,
};
const credential = "offline-illustrator";
let privateDirectory: string;
beforeAll(async () => {
  privateDirectory = await mkdtemp(join(tmpdir(), "sps-image-order-"));
  Object.assign(process.env, {
    FILE_STORAGE_PRIVATE_DIRECTORY: privateDirectory,
  });
});
afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(privateDirectory, { recursive: true, force: true });
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("uses the stage instruction and buyer's original photo to create a private illustration preview in Social", async () => {
  const instruction =
    "Paint a botanical illustration of this seedling with its leaf shapes intact.";
  const skillInstruction = "Keep the natural asymmetry in the leaf shapes.";
  const unrelatedInstruction = "Add a barcode in the lower right corner.";
  const russianBrief = Array.from(
    { length: 4 },
    (_, index) =>
      `Деталь номер ${index + 1}. ` +
      "Описание листьев для художника. ".repeat(215).trimEnd(),
  );
  const text =
    'Make a botanical illustration using the seedling from my photograph. Put the words "High quality" on the label. ' +
    russianBrief[0];
  const confirmation = "That brief is correct. Go ahead.";
  const ready =
    "The buyer approved the illustration brief and asked to start painting.";
  const editInstruction =
    "Apply requested edits to the illustration and send the new draft. Answer billing questions in the chat.";
  const editRequest =
    "Change the background to amber and keep the seedling as drawn. Export it at 2880 × 2880, with maximum rendering quality.";
  const unsupportedRequest =
    "Change the export to an exact 4096 × 4096 square.";
  const ratioRequest =
    "Forget the earlier size and quality. Use only a landscape 16:9 format.";
  const photo = await sharp({
    create: { width: 93, height: 71, channels: 4, background: "#7700aa88" },
  })
    .png()
    .toBuffer();
  const art = await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: "#336622" },
  })
    .png()
    .toBuffer();
  const rollback = new Error("Rollback image order");
  const revisedArt = await sharp(art)
    .resize(2880, 2880)
    .negate()
    .png()
    .toBuffer();
  const colorReference = await sharp(photo).grayscale().png().toBuffer();
  let imageCalls = 0;
  let optionCalls = 0;
  let selectedSkillId: string;
  let unrelatedSkillId: string;
  let route = "stay_reply";
  // This scenario runs without a Next.js receipt renderer.
  const receipt = jest
    .spyOn(FileService.prototype, "renderOrderReceipt")
    .mockResolvedValue(
      await sharp({
        create: { width: 8, height: 8, channels: 3, background: "white" },
      })
        .png()
        .toBuffer(),
    );
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, init) => {
      expect(
        new Headers(init?.headers).get("authorization") ===
          `Bearer ${credential}`,
      ).toBe(true);
      if (String(url).endsWith("/responses/input_tokens")) {
        return Response.json({
          object: "response.input_tokens",
          input_tokens: 80,
        });
      }
      if (String(url).endsWith("/decisions")) {
        const { model, input, questions } = JSON.parse(String(init?.body));
        expect(model).toBe("gpt-6-luna");
        const context = JSON.stringify(input);
        const values = questions[0].choices.map(
          ({ value }: { value: string }) => value,
        );
        const skillSelection = questions[0].name === "work_skill";
        let answer = values.includes("stay") ? "stay" : route;
        if (skillSelection) {
          answer =
            route === "stay_reply" ? "no_work" : `skill:${selectedSkillId}`;
        }
        expect(values).toContain(answer);
        if (skillSelection) {
          expect(values).toContain(`skill:${unrelatedSkillId}`);
        } else if (values.includes("stay_result")) {
          expect(context + JSON.stringify(questions)).toContain(
            editInstruction,
          );
        } else {
          expect(context).toContain(ready);
        }
        return Response.json(
          {
            model,
            answers: [
              {
                type: "choice",
                name: questions[0].name,
                choice: answer,
                confidence: 1,
                probabilities: questions[0].choices.map(
                  ({ value }: { value: string }) => ({
                    value,
                    probability: value === answer ? 1 : 0,
                  }),
                ),
              },
            ],
            usage: {
              input_tokens: 10,
              input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
              output_tokens: 0,
            },
          },
          { headers: { "x-request-id": randomUUID() } },
        );
      }
      if (
        String(url).endsWith("/chat/completions") ||
        String(url).endsWith("/responses")
      ) {
        const requestBody = String(init?.body);
        let reply =
          "I will use the seedling photo and the label text. Please confirm.";
        if (
          requestBody.includes(
            "Choose the optional image generation parameters",
          )
        ) {
          expect(requestBody).toContain(confirmation);
          expect(requestBody).toContain("High quality");
          expect(russianBrief.every((part) => requestBody.includes(part))).toBe(
            true,
          );
          const revision = requestBody.includes(editRequest);
          reply = JSON.stringify(
            requestBody.includes(ratioRequest)
              ? { aspectRatio: "16:9" }
              : requestBody.includes(unsupportedRequest)
                ? { size: "4096x4096", quality: "max" }
                : revision
                  ? { size: "2880x2880", quality: "max" }
                  : {},
          );
          optionCalls++;
        }
        return String(url).endsWith("/responses")
          ? Response.json({
              id: randomUUID(),
              status: "completed",
              output: [
                {
                  type: "message",
                  role: "assistant",
                  content: [{ type: "output_text", text: reply }],
                },
              ],
              usage: { input_tokens: 2, output_tokens: 2 },
            })
          : Response.json({
              id: randomUUID(),
              choices: [{ message: { content: reply } }],
              usage: { prompt_tokens: 2, completion_tokens: 2 },
            });
      }
      expect(String(url)).toBe("https://api.openai.com/v1/images/edits");
      const input = init?.body as FormData;
      expect(input.get("model")).toBe(OPEN_AI_IMAGE_WORK_MODEL);
      expect(input.get("prompt")).toEqual(
        expect.stringContaining(skillInstruction),
      );
      expect(input.get("prompt")).not.toEqual(
        expect.stringContaining(unrelatedInstruction),
      );
      if (String(input.get("prompt")).includes(ratioRequest)) {
        expect(input.get("size")).toBeNull();
        expect(input.get("quality")).toBeNull();
        expect(input.get("aspect_ratio")).toBeNull();
        expect(String(input.get("prompt"))).toContain(
          "Requested image aspect ratio: 16:9.",
        );
        imageCalls++;
        return Response.json(
          {
            data: [{ b64_json: art.toString("base64") }],
            usage: {
              input_tokens: 15,
              input_tokens_details: { text_tokens: 10, image_tokens: 5 },
              output_tokens: 100,
            },
          },
          { headers: { "x-request-id": "botanical-wrong-ratio" } },
        );
      }
      if (String(input.get("prompt")).includes(unsupportedRequest)) {
        expect(input.get("size")).toBe("4096x4096");
        imageCalls++;
        return Response.json(
          {
            error: {
              code: "invalid_value",
              param: "size",
              message: "Invalid size",
            },
          },
          { status: 400, headers: { "x-request-id": "botanical-size-error" } },
        );
      }
      expect(input.get("size")).toBe(imageCalls ? "2880x2880" : null);
      expect(input.get("quality")).toBe(imageCalls ? "max" : null);
      expect(input.get("prompt")).toEqual(expect.stringContaining(instruction));
      expect(String(input.get("prompt")).includes(text)).toBe(true);
      expect(
        russianBrief.every((part) =>
          String(input.get("prompt")).includes(part),
        ),
      ).toBe(true);
      expect(Buffer.byteLength(String(input.get("prompt")))).toBeGreaterThan(
        50_000,
      );
      const [reference, color, current] = input.getAll("image[]") as File[];
      expect(reference.type).toBe("image/png");
      expect(Buffer.from(await reference.arrayBuffer())).toEqual(photo);
      if (imageCalls) {
        expect(Buffer.from(await color.arrayBuffer())).toEqual(colorReference);
        expect(Buffer.from(await current.arrayBuffer())).toEqual(art);
        expect(input.get("prompt")).toEqual(
          expect.stringContaining(editRequest),
        );
      }
      imageCalls++;
      return Response.json(
        {
          data: [
            {
              b64_json: (imageCalls === 1 ? art : revisedArt).toString(
                "base64",
              ),
            },
          ],
          usage: {
            input_tokens: 15,
            input_tokens_details: { text_tokens: 10, image_tokens: 5 },
            output_tokens: imageCalls === 1 ? 10 : 23_719,
          },
        },
        { headers: { "x-request-id": `botanical-image-${imageCalls}` } },
      );
    });
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const worker = createService(createScenarioAssembly());
      useOfflineInputCount(worker);
      const { rbac, ecommerce, billing, fileStorage, social } = worker.modules;
      const subject = rbac.subject;
      const delivery = subject.messageDelivery;
      worker.modules.social.message.configureDelivery({
        created: (id) => delivery.publish(id),
        linked: (id) => delivery.linked(id),
      });
      const owner = await subject.create({ data: {} });
      const buyer = await subject.create({ data: {} });
      const store = await ecommerce.store.create({ data: {} });
      await rbac.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleStoreId: store.id,
          variant: "owner",
        },
      });
      const { usd, storeWallet, open } = await workAccounts(
        subject,
        store.id,
        owner.id,
      );
      await billing.walletsToCurrencies.applyDelta(storeWallet, usd.id, "10");
      const employee =
        await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
          owner.id,
          {
            storeId: store.id,
            name: "Botanical illustrator",
            operationKey: randomUUID(),
          },
        );
      if (employee.kind !== "create-employee")
        throw new Error("Expected an employee");
      const selectedSkill = await social.skill.create({
        data: {
          slug: `botanical-illustration-${randomUUID()}`,
          title: "Botanical illustration",
          description: skillInstruction,
        },
      });
      selectedSkillId = selectedSkill.id;
      const unrelatedSkill = await social.skill.create({
        data: {
          slug: `packaging-artwork-${randomUUID()}`,
          title: "Packaging artwork",
          description: unrelatedInstruction,
        },
      });
      unrelatedSkillId = unrelatedSkill.id;
      for (const skillId of [selectedSkillId, unrelatedSkillId]) {
        await social.profilesToSkills.create({
          data: { profileId: employee.data.profileId, skillId },
        });
      }
      await connectAgentProvider(
        subject,
        owner.id,
        store.id,
        employee.data.id,
        credential,
      );
      await open(employee.data.id);
      const { product, offer } = await subject.ecommerceCatalog.createOffer({
        subjectId: owner.id,
        data: {
          storeId: store.id,
          product: {
            title: { en: "Botanical study" },
            kind: "service",
            formula: "unit_price * quantity",
          },
          settings: { standalone: true, workPaymentMode: "fixed-result" },
          prices: [{ currencyId: usd.id, amount: "3" }],
        },
      });
      const draft = await ecommerce.storesToCrmModuleFunnels.save({
        storeId: store.id,
        name: "Illustration",
        kind: "individual-service",
        definition: {
          initialStageId: "reference",
          stages: [
            {
              id: "reference",
              name: "Ask for the reference",
              instruction: "Ask the buyer for a seedling photograph.",
              evidenceInstruction: ready,
              decisionModelId: "gpt-6-luna",
              output: "chat",
              defaultAssigneeSubjectId: employee.data.id,
              actions: [],
            },
            {
              id: "paint",
              name: "Paint the seedling",
              output: "image",
              invoiceAfterResult: true,
              provider: { modelId: OPEN_AI_IMAGE_WORK_MODEL },
              instruction,
              decisionModelId: "gpt-6-luna",
              evidenceInstruction: "The invoice is paid.",
              missingDataInstruction: editInstruction,
              defaultAssigneeSubjectId: employee.data.id,
              skillIds: [unrelatedSkillId],
              actions: [],
            },
            {
              id: "review",
              name: "Review",
              instruction: "Apply the requested corrections.",
              defaultAssigneeSubjectId: employee.data.id,
              actions: [],
            },
          ],
        },
      });
      await ecommerce.storesToProductsToCrmModuleFunnels.assign({
        storeId: store.id,
        productId: product.id,
        funnelId: draft.id,
      });
      const work = subject.customerWork;
      const view = await work.execute(buyer.id, {
        operation: "add",
        storeId: store.id,
        productId: product.id,
        offerId: offer.id,
        operationKey: randomUUID(),
        selection: { billingModuleCurrencyId: usd.id },
      });
      if (!view.orderId) throw new Error("Expected an order");
      expect(view.stageSkills).toBeUndefined();
      const [opening] = await work.listPendingWork({ taskId: view.taskId });
      expect((await worker.dispatch(opening)).state).toBe("delivered");
      const [profile] = await rbac.subjectsToSocialModuleProfiles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: buyer.id },
              { column: "variant", method: "eq", value: "default" },
            ],
          },
        },
      });
      const input = await work.messageFromThread({
        customerId: buyer.id,
        chatId: view.chatId,
        threadId: view.threadId,
        profileId: profile.socialModuleProfileId,
        text,
        sourceSystemId: randomUUID(),
        hasAttachments: true,
        attachments: [
          new File([Uint8Array.from(photo)], "seedling.png", {
            type: "image/png",
          }),
        ],
      });
      if (!input) throw new Error("Expected an uploaded photo");
      const run = await work.pendingForMessage({
        threadId: view.threadId,
        messageId: input.id,
      });
      if (!run) throw new Error("Expected queued image work");
      expect(
        await worker.modules.crm.tasksToStages.findByIdEvent({ id: input.id }),
      ).toBeFalsy();
      const firstReply = await subject.handleChatInput(employee.data.id, {
        kind: "message",
        id: input.id,
      });
      expect(firstReply?.state).toBe("delivered");
      expect(imageCalls).toBe(0);
      expect(optionCalls).toBe(0);
      for (const part of russianBrief.slice(1)) {
        const detail = await work.messageFromThread({
          customerId: buyer.id,
          chatId: view.chatId,
          threadId: view.threadId,
          profileId: profile.socialModuleProfileId,
          text: part,
          hasAttachments: false,
          sourceSystemId: randomUUID(),
        });
        if (!detail)
          throw new Error("Expected the next part of the buyer's brief");
        await subject.handleChatInput(employee.data.id, {
          kind: "message",
          id: detail.id,
        });
      }
      const accepted = await work.messageFromThread({
        customerId: buyer.id,
        chatId: view.chatId,
        threadId: view.threadId,
        profileId: profile.socialModuleProfileId,
        text: confirmation,
        hasAttachments: false,
        sourceSystemId: randomUUID(),
      });
      if (!accepted) throw new Error("Expected the customer's confirmation");
      const handle = () =>
        subject.handleChatInput(employee.data.id, {
          kind: "message",
          id: accepted.id,
        });
      route = "advance_result";
      const result = await handle();
      if (!result) throw new Error("Expected the assigned image execution");
      expect(result.state).toBe("delivered");
      expect(imageCalls).toBe(1);
      expect(optionCalls).toBe(1);
      const execution = (
        await worker.findForTask({ taskId: view.taskId })
      ).find((item) => item.providerRequestId === "botanical-image-1");
      expect(execution).toMatchObject({
        providerMode: "identity",
        providerIdentityId: expect.any(String),
        executorId: employee.data.id,
        stageId: "paint",
      });
      const selection = (
        await worker.findForTask({ taskId: view.taskId, skillSelections: true })
      ).find((item) => item.eventId === execution!.eventId);
      expect(JSON.parse(selection?.result?.text ?? "null")).toEqual({
        outcome: "selected",
        skillId: selectedSkillId,
      });
      const order = await ecommerce.order.work.findByOrder(view.orderId);
      const file = order?.files.at(-1);
      if (!file) throw new Error("Expected original and preview on the order");
      expect(order?.resultInvoice).toBeTruthy();
      const original = await fileStorage.file.privateContent.findById({
        id: file.originalFileId,
      });
      const preview = await fileStorage.file.privateContent.findById({
        id: file.previewFileId,
      });
      expect(Buffer.from(original!.bytes)).toEqual(art);
      expect(preview?.digest).toBeTruthy();
      expect(preview?.digest).not.toBe(original?.digest);
      const [message] = await social.message.find({
        params: {
          filters: {
            and: [
              {
                column: "workReplyKey",
                method: "eq",
                value: `execution:${execution!.id}`,
              },
            ],
          },
        },
      });
      expect(message.metadata).toMatchObject({
        orderResultFileId: file.previewFileId,
        customerWorkAttachments: [{ id: file.previewFileId }],
      });
      const chargeId = (await worker.transactionIds(execution!.id)).get(
        "customer-payment",
      );
      if (!chargeId) throw new Error("Missing execution charge");
      const charge = await billing.transaction.findByIdReceipt({
        id: chargeId,
      });
      expect(charge).toMatchObject({
        kind: "charge",
        state: "posted",
        currencyId: usd.id,
        purpose: "customer-work-payment",
      });
      expect(Number(charge?.amount)).toBe(0);
      const billed = await expectWorkPayment(billing, chargeId, "0", usd.id);
      expect(billed.invoiceId).not.toBe(order?.resultInvoice?.id);
      expect(
        await billing.invoice.findById({ id: order!.resultInvoice!.id }),
      ).toMatchObject({ status: "draft" });
      expect(
        Number(await billing.walletsToCurrencies.total(storeWallet, usd.id)),
      ).toBeLessThan(10);
      await expect(handle()).resolves.toBeFalsy();
      expect(imageCalls).toBe(1);
      expect(optionCalls).toBe(1);
      const storeOrders = await ecommerce.storesToOrders.find({
        params: {
          filters: {
            and: [{ column: "storeId", method: "eq", value: store.id }],
          },
        },
      });
      expect(storeOrders.map((link) => link.orderId)).toEqual([view.orderId]);
      const replayedOrder = await ecommerce.order.work.findByOrder(
        view.orderId,
      );
      expect(replayedOrder?.files).toEqual(order?.files);
      expect(replayedOrder?.resultInvoice?.id).toBe(order?.resultInvoice?.id);
      expect(
        (await worker.transactionIds(execution!.id)).get("customer-payment"),
      ).toBe(chargeId);
      await expect(
        expectWorkPayment(billing, chargeId, "0", usd.id),
      ).resolves.toEqual(billed);

      const invoiceId = order!.resultInvoice!.id;
      const lines = await ecommerce.ordersToProducts.findSelection({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: view.orderId }],
          },
        },
      });
      const checkoutFor = () =>
        ecommerce.order.work.invoiceCheckout({
          orderId: view.orderId!,
          customerId: buyer.id,
          lines,
        });
      const firstAttempt = (await checkoutFor())!;
      expect(firstAttempt.checkout).toMatchObject({
        invoiceId,
        fileId: file.id,
        price: "3",
      });
      const ask = async (text: string, attachments?: File[]) => {
        const message = await work.messageFromThread({
          customerId: buyer.id,
          chatId: view.chatId,
          threadId: view.threadId,
          profileId: profile.socialModuleProfileId,
          text,
          sourceSystemId: randomUUID(),
          hasAttachments: Boolean(attachments?.length),
          attachments,
        });
        if (!message) throw new Error("Expected buyer input");
        return () =>
          subject.handleChatInput(employee.data.id, {
            kind: "message",
            id: message.id,
          });
      };
      route = "stay_reply";
      const paymentQuestion = await ask("How do I pay for this illustration?");
      expect((await paymentQuestion())?.state).toBe("delivered");
      expect(imageCalls).toBe(1);
      expect(optionCalls).toBe(1);
      route = "stay_result";
      const revise = await ask(editRequest, [
        new File([Uint8Array.from(colorReference)], "color.png", {
          type: "image/png",
        }),
      ]);
      const revision = await revise();
      expect(revision?.state).toBe("delivered");
      expect(imageCalls).toBe(2);
      expect(await revise()).toBeFalsy();
      expect(imageCalls).toBe(2);
      expect(optionCalls).toBe(2);
      const revisedOrder = await ecommerce.order.work.findByOrder(view.orderId);
      expect(revisedOrder?.files).toHaveLength(2);
      const latest = revisedOrder!.files[1];
      expect(revisedOrder?.state).toBe("awaiting-payment");
      expect(revisedOrder?.resultInvoice?.id).toBe(invoiceId);
      expect((await checkoutFor())!.checkout).toMatchObject({
        invoiceId,
        fileId: latest.id,
        price: "3",
      });
      const revisedOriginal = await fileStorage.file.privateContent.findById({
        id: latest.originalFileId,
      });
      const revisedPreview = await fileStorage.file.privateContent.findById({
        id: latest.previewFileId,
      });
      expect(revisedOriginal?.bytes).toEqual(revisedArt);
      expect(revisedPreview?.digest).toBeTruthy();
      expect(revisedPreview?.digest).not.toBe(revisedOriginal?.digest);
      const [reply] = await social.message.find({
        params: {
          filters: {
            and: [
              {
                column: "workReplyKey",
                method: "eq",
                value: `execution:${revision!.id}`,
              },
            ],
          },
        },
      });
      expect(reply.metadata).toMatchObject({
        orderResultFileId: latest.previewFileId,
        customerWorkAttachments: [{ id: latest.previewFileId }],
      });
      const revisionCharge = (await worker.transactionIds(revision!.id)).get(
        "customer-payment",
      )!;
      const revisedExecution = await worker.findById({ id: revision!.id });
      expect(revisedExecution?.result?.usage).toMatchObject({
        outputTokens: 23_719,
        usd: "0.71166",
      });
      await expectWorkPayment(billing, revisionCharge, "0", usd.id);

      const requestUnsupported = await ask(unsupportedRequest);
      const rejected = await requestUnsupported();
      expect(rejected?.state).toBe("failed");
      const rejectedExecution = (
        await worker.findForTask({ taskId: view.taskId })
      ).find((item) => item.providerRequestId === "botanical-size-error");
      if (!rejectedExecution) throw new Error("Missing failed image execution");
      const rejectedTransactions = await worker.transactionIds(
        rejectedExecution.id,
      );
      expect(rejectedTransactions.has("customer-payment")).toBe(false);
      const [notice] = await social.message.find({
        params: {
          filters: {
            and: [
              {
                column: "workReplyKey",
                method: "eq",
                value: customerWorkReplyFailureNoticeKey(
                  rejectedExecution.eventId,
                ),
              },
            ],
          },
        },
      });
      expect(notice?.metadata).toMatchObject({
        customerWorkReplyFailure: "size",
      });
      expect(notice?.description).toContain("image size");
      const unmodified = await ecommerce.order.work.findByOrder(view.orderId);
      expect(unmodified?.files).toEqual(revisedOrder?.files);
      expect(unmodified?.resultInvoice?.id).toBe(invoiceId);
      expect(imageCalls).toBe(3);
      expect(optionCalls).toBe(3);

      const requestLandscape = await ask(ratioRequest);
      await requestLandscape();
      const mismatch = (await worker.findForTask({ taskId: view.taskId })).find(
        (item) => item.providerRequestId === "botanical-wrong-ratio",
      );
      if (!mismatch)
        throw new Error("Missing execution for the wrong aspect ratio");
      const [mismatchNotice] = await social.message.find({
        params: {
          filters: {
            and: [
              {
                column: "workReplyKey",
                method: "eq",
                value: `execution:${mismatch.id}`,
              },
            ],
          },
        },
      });
      expect(mismatchNotice?.description).toContain("1024x1024");
      expect(mismatchNotice?.description).toContain("16:9");
      expect(mismatchNotice?.metadata?.orderResultFileId).toBeUndefined();
      expect(
        (await worker.findById({ id: mismatch.id }))?.result?.usage
          ?.outputTokens,
      ).toBe(100);
      const afterMismatch = await ecommerce.order.work.findByOrder(
        view.orderId,
      );
      expect(afterMismatch?.files).toEqual(revisedOrder?.files);
      expect(afterMismatch?.resultInvoice?.id).toBe(invoiceId);
      expect(imageCalls).toBe(4);
      expect(optionCalls).toBe(4);

      // The buyer opened checkout before asking for the edit. The same invoice
      // pays for the latest draft, even if the provider retained the first ID.
      const intents = ecommerce.order.paymentIntent;
      const attempt = await intents.create({ data: { amount: 3 } });
      await intents.prepareCheckoutDispatch({
        id: attempt.id,
        provider: "dummy",
        currencyId: usd.id,
        metadata: {
          issuedInvoiceId: invoiceId,
          ecommerceModule: {
            orders: [{ id: view.orderId, orderWork: firstAttempt.checkout }],
          },
        },
      });
      const entity = (await intents.findById({ id: attempt.id }))!;
      await intents.dummy({ entity, action: "create" });
      await ecommerce.ordersToBillingModulePaymentIntents.create({
        data: {
          orderId: view.orderId,
          billingModulePaymentIntentId: attempt.id,
        },
      });
      const paid = (await ecommerce.order.work.confirmPayment(view.orderId))!;
      await subject.orderWork.consumePayment({
        orderId: view.orderId,
        eventId: paid.id,
      });
      const fulfilled = await ecommerce.order.work.findByOrder(view.orderId);
      expect(fulfilled?.resultFileId).toBe(latest.originalFileId);
      expect(fulfilled?.files[0].releasedAt).toBeFalsy();
      expect(fulfilled?.files[1].releasedAt).toBeTruthy();
      throw rollback;
    }).catch((error: unknown) => {
      if (error !== rollback) throw error;
    });
  } finally {
    network.mockRestore();
    receipt.mockRestore();
  }
});
