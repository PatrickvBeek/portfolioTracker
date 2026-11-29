import { extent as d3Extent } from "d3-array";
import { scaleLinear as d3LinearScale } from "d3-scale";
import { ForecastResult } from "pt-domain";
import { YAxisProps } from "recharts";
import { addMonths } from "../../utility/dates";
import { formatAxisValue, getAxisUnit } from "../charts/chartUtils";
import { ChartDataPoint } from "../charts/chartTypes";

export type WithdrawalPlannerChartDataSets =
  | "median"
  | "uncertaintyBand"
  | "cashFlow";
export type WithdrawalPlannerChartData =
  ChartDataPoint<WithdrawalPlannerChartDataSets>[];

const AXIS_HEADROOM = 0.1;
const AXIS_TICK_COUNT = 5;

export type PlannerChartAxisProps = Omit<
  Partial<YAxisProps>,
  "domain" | "ticks" | "tickFormatter"
> & {
  domain: [number, number];
  ticks: number[];
  tickFormatter: (value: number) => string;
};

const buildNumericAxis = (values: number[]): PlannerChartAxisProps => {
  const [rawMin, rawMax] = d3Extent(values);
  const min = rawMin ?? 0;
  const max = rawMax ?? 0;
  const bottom = min < 0 ? min * (1 + AXIS_HEADROOM) : 0;
  const top = max > 0 ? max * (1 + AXIS_HEADROOM) : 1;
  const domain: [number, number] = [bottom, top];
  const ticks = d3LinearScale().domain(domain).ticks(AXIS_TICK_COUNT);
  const unit = getAxisUnit(Math.max(Math.abs(bottom), Math.abs(top)));

  return {
    type: "number",
    domain,
    ticks,
    tickFormatter: (value: number) => formatAxisValue(value, unit),
    tick: { fill: "var(--color-text)" },
    axisLine: { stroke: "var(--color-border)" },
    tickLine: { stroke: "var(--color-border)" },
  };
};

export const getPlannerChartYAxisProps = (
  data: WithdrawalPlannerChartData,
  options: { includeCashFlow?: boolean } = {}
): PlannerChartAxisProps => {
  const values = data.flatMap((point) => {
    const lowerBand = Array.isArray(point.uncertaintyBand)
      ? point.uncertaintyBand[0]
      : undefined;
    const rawCashFlow = point.cashFlow;
    const cashFlow =
      options.includeCashFlow &&
      typeof rawCashFlow === "number" &&
      rawCashFlow > 0
        ? rawCashFlow
        : undefined;

    return [point.median, lowerBand, cashFlow].filter(
      (value): value is number => Number.isFinite(value)
    );
  });

  return buildNumericAxis(values);
};

export const buildPlannerChartData = (
  discountedResult: ForecastResult,
  startTimestamp: number,
  startingCashFlow: number
): WithdrawalPlannerChartData => {
  const { median, confidenceLow, confidenceHigh, cashFlows } = discountedResult;

  return median.map((_: number, index: number) => ({
    timestamp: addMonths(startTimestamp, index + 1).getTime(),
    median: median[index],
    uncertaintyBand: [confidenceLow[index], confidenceHigh[index]],
    cashFlow: startingCashFlow + cashFlows[index],
  }));
};
