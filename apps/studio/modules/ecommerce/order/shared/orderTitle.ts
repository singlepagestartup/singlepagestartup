export function orderTitle(id: string, language: "en" | "ru") {
  const number = id.startsWith("SPS-") ? id : id.slice(0, 8);
  return (language === "en" ? "Order #" : "Заказ №") + number;
}
