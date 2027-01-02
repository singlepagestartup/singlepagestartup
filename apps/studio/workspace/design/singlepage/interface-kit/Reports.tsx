import {
  ActivityTimeline,
  ComparisonChart,
  FilteredList,
  Metrics,
} from "./ReportBlocks";
import { Specimen } from "./primitives";

const samples = {
  metrics: {
    title: "Итоги месяца",
    items: [
      { title: "Новые заявки", value: "48", note: "На 6 больше, чем в мае" },
      { title: "Встречи", value: "32", note: "Каждая третья онлайн" },
      { title: "Новые проекты", value: "12", note: "В работе ещё 4 проекта" },
    ],
  },
  chart: {
    title: "Источники обращений",
    unit: "число заявок",
    items: [
      { label: "Рекомендации", value: 21 },
      { label: "Сайт", value: 16 },
      { label: "Соцсети", value: 8 },
      { label: "Выставки", value: 3 },
    ],
  },
  timeline: {
    title: "Последние события",
    items: [
      {
        date: "30 июня, 14:30",
        title: "Согласовали макет",
        description: "Кофейня «Север» · Меню для летней веранды",
      },
      {
        date: "29 июня, 10:00",
        title: "Провели первую встречу",
        description: "Мастерская «Глина» · Интернет-магазин",
      },
      {
        date: "27 июня, 16:20",
        title: "Передали файлы в печать",
        description: "Издательство «Лист» · Каталог книг",
      },
    ],
  },
  records: {
    title: "Проекты бюро",
    items: [
      {
        title: "Меню кофейни «Север»",
        category: "Печать",
        date: "30 июня",
        status: "Готово",
        tone: "success",
      },
      {
        title: "Магазин мастерской «Глина»",
        category: "Сайты",
        date: "29 июня",
        status: "В работе",
        tone: "neutral",
      },
      {
        title: "Каталог издательства «Лист»",
        category: "Печать",
        date: "27 июня",
        status: "На проверке",
        tone: "review",
      },
      {
        title: "Сайт фотостудии «Луч»",
        category: "Сайты",
        date: "24 июня",
        status: "Готово",
        tone: "success",
      },
    ],
  },
} as const;

export default function Reports() {
  return (
    <div className="grid min-w-0 gap-6 [overflow-wrap:anywhere]">
      <Specimen
        inline
        id="metrics"
        title="Ключевые показатели"
        description="Покажите значения за один период. Под каждым числом уточните, с чем его сравнивают."
      >
        <Metrics {...samples.metrics} />
      </Specimen>
      <Specimen
        inline
        id="comparison-chart"
        title="Сравнение значений"
        description="Начинайте шкалу с нуля. Подпишите значения рядом с полосами, чтобы их можно было прочесть без наведения."
      >
        <ComparisonChart {...samples.chart} />
      </Specimen>
      <Specimen
        inline
        id="activity-timeline"
        title="Лента событий"
        description="Поставьте последнее событие первым. Время и контекст оставьте на втором плане."
      >
        <ActivityTimeline {...samples.timeline} />
      </Specimen>
      <Specimen
        inline
        id="filtered-list"
        title="Список с фильтрами"
        description="Выберите категорию и введите часть названия. На узком экране категория и дата переходят под название проекта."
      >
        <FilteredList {...samples.records} />
      </Specimen>
    </div>
  );
}
