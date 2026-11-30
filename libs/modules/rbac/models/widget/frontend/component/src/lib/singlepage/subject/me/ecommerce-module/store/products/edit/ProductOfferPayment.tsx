import { useState, type FormEvent } from "react";
import type { ICatalogContext } from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import {
  PaymentTiming,
  offerPaymentSettings,
  offerPaymentTiming,
} from "../../../offer/create/PaymentTiming";

interface IProps {
  subjectId: string;
  offer: ICatalogContext["offers"][number];
  language: string;
  onRefresh: () => Promise<unknown>;
}

export function ProductOfferPayment({
  subjectId,
  offer,
  language,
  onRefresh,
}: IProps) {
  const ru = language === "ru";
  const mutation = api.ecommerceModuleCatalogMutation();
  const [timing, setTiming] = useState(offerPaymentTiming(offer.settings));
  const [feedback, setFeedback] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    try {
      await mutation.mutateAsync({
        id: subjectId,
        data: {
          entity: "stores-to-products",
          method: "PATCH",
          recordId: offer.id,
          data: {
            settings: offerPaymentSettings(timing, offer.settings),
          },
        },
      });
      await onRefresh();
      setFeedback(ru ? "Условия оплаты сохранены." : "Payment terms saved.");
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : ru
            ? "Не удалось сохранить условия оплаты."
            : "Could not save payment terms.",
      );
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 border-t border-border pt-5">
      <h3 className="font-semibold">
        {ru ? "Условия оплаты" : "Payment terms"}
      </h3>
      <PaymentTiming
        settings={offer.settings}
        language={language}
        onChange={setTiming}
      />
      <button
        className={settingsFormStyles.secondary}
        type="submit"
        disabled={
          mutation.isPending || timing === offerPaymentTiming(offer.settings)
        }
      >
        {ru ? "Сохранить условия оплаты" : "Save payment terms"}
      </button>
      {feedback && (
        <p role="status" className="text-sm">
          {feedback}
        </p>
      )}
    </form>
  );
}
