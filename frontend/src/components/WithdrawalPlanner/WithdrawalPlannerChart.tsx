import { isArray } from "radash";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  asLocaleEuro,
  CHART_GRID_STROKE,
  DEFAULT_LINE_PROPS,
  getTimeAxisProps,
  TOOLTIP_STYLE,
} from "../charts/chartUtils";
import {
  WithdrawalPlannerChartData,
  WithdrawalPlannerChartDataSets,
  getPlannerChartYAxisProps,
} from "./WithdrawalPlannerChart.logic";

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
});

export interface WithdrawalPlannerChartLabels {
  band: string;
  median: string;
  cashFlow?: string;
}

export const WithdrawalPlannerChart = ({
  data,
  labels,
  retirementTimestamp,
}: {
  data: WithdrawalPlannerChartData;
  labels: WithdrawalPlannerChartLabels;
  retirementTimestamp?: number;
}) => {
  const hasCashFlow = labels.cashFlow !== undefined;

  return (
    <ComposedChart
      data={data}
      margin={{ bottom: 30 }}
      desc={`Projected balance chart: ${labels.median}, ${labels.band}`}
    >
      <Legend verticalAlign="bottom" />
      <XAxis {...getTimeAxisProps(data)} />
      <YAxis
        {...getPlannerChartYAxisProps(data, { includeCashFlow: hasCashFlow })}
        width="auto"
        allowDataOverflow
      />
      <CartesianGrid stroke={CHART_GRID_STROKE} />

      <Area
        {...DEFAULT_LINE_PROPS}
        dataKey="uncertaintyBand"
        type="linear"
        stroke="var(--color-success)"
        strokeWidth={0}
        fill="var(--color-success-soft)"
        connectNulls
        name={labels.band}
      />

      {labels.cashFlow !== undefined && (
        <Line
          {...DEFAULT_LINE_PROPS}
          dataKey={"cashFlow" satisfies WithdrawalPlannerChartDataSets}
          name={labels.cashFlow}
          stroke="var(--color-accent-hover)"
          strokeDasharray="2 4"
          strokeWidth={2}
        />
      )}

      <Line
        {...DEFAULT_LINE_PROPS}
        dataKey={"median" satisfies WithdrawalPlannerChartDataSets}
        name={labels.median}
        stroke="var(--color-success)"
        strokeDasharray="8 4"
        strokeWidth={2}
        type={"linear"}
      />

      {retirementTimestamp !== undefined && (
        <ReferenceLine
          x={retirementTimestamp}
          stroke="var(--color-text-muted)"
          strokeDasharray="4 4"
          label={{
            value: "Retirement",
            position: "insideTopRight",
            fill: "var(--color-text-muted)",
            fontSize: 12,
          }}
        />
      )}

      <Tooltip
        contentStyle={TOOLTIP_STYLE}
        formatter={(value, name) =>
          isArray(value)
            ? [
                `${asLocaleEuro(value[0], 0)} - ${asLocaleEuro(value[1], 0)}`,
                name,
              ]
            : [asLocaleEuro(Number(value), 0), name]
        }
        labelFormatter={(value) => MONTH_YEAR_FORMATTER.format(Number(value))}
      />
    </ComposedChart>
  );
};
