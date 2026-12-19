"use client";

import { Form, Button } from "@sps/shared-ui-shadcn";
import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/ecommerce/models/order/sdk/client";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";

const formSchema = z.object({});

export function Component(props: IComponentPropsExtended) {
  const router = useRouter();
  const createOrder = api.create();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {},
  });

  function onSubmit(data: z.infer<typeof formSchema>) {
    createOrder.mutate(
      { data },
      {
        onSuccess(order) {
          props.successCallback?.(order);
          router.refresh();
        },
      },
    );
  }

  return (
    <div
      data-module="ecommerce"
      data-model="order"
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <Form {...form}>
        <Button
          onClick={form.handleSubmit(onSubmit)}
          variant="primary"
          disabled={createOrder.isPending}
        >
          Add to cart
        </Button>
      </Form>
    </div>
  );
}
