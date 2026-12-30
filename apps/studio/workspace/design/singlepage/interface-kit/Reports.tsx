import { samples } from "../content-blocks/page-examples";
import {
  ActivityTimeline,
  ComparisonChart,
  FilteredList,
  Metrics,
} from "./ReportBlocks";
import { Specimen } from "./primitives";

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
        description="Выберите категорию и введите часть названия. Счётчик покажет, сколько записей осталось."
      >
        <FilteredList {...samples.records} />
      </Specimen>
    </div>
  );
}
