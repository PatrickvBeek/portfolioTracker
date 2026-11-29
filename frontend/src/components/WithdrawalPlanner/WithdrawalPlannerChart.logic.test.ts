import { formatAxisValue, getAxisUnit } from "../charts/chartUtils";
import {
  buildPlannerChartData,
  getPlannerChartYAxisProps,
} from "./WithdrawalPlannerChart.logic";

describe("buildPlannerChartData", () => {
  it("maps an already discounted result without discounting again", () => {
    const start = new Date(2021, 0, 15).getTime();

    const result = buildPlannerChartData(
      {
        median: [100, 90],
        confidenceLow: [80, 70],
        confidenceHigh: [120, 110],
        cashFlows: [10, 20],
      },
      start,
      500
    );

    expect(result).toEqual([
      {
        timestamp: new Date(2021, 1, 1).getTime(),
        median: 100,
        uncertaintyBand: [80, 120],
        cashFlow: 510,
      },
      {
        timestamp: new Date(2021, 2, 1).getTime(),
        median: 90,
        uncertaintyBand: [70, 110],
        cashFlow: 520,
      },
    ]);
  });

  it("keeps negative cash flow in the data", () => {
    const result = buildPlannerChartData(
      {
        median: [100],
        confidenceLow: [80],
        confidenceHigh: [120],
        cashFlows: [-250],
      },
      new Date(2021, 0, 15).getTime(),
      0
    );

    expect(result[0]?.cashFlow).toBe(-250);
  });
});

const point = (
  median: number,
  uncertaintyBand: [number, number],
  cashFlow = 0
) => ({ timestamp: 0, median, uncertaintyBand, cashFlow });

describe("getPlannerChartYAxisProps", () => {
  it("ignores the upper band for the domain", () => {
    const props = getPlannerChartYAxisProps([point(200, [100, 5_000])]);
    expect(props.domain?.[1]).toBeCloseTo(220);
    expect(props.domain?.[1]).toBeLessThan(5_000);
  });

  it("ignores hidden cash flow for the domain", () => {
    const props = getPlannerChartYAxisProps([
      point(200, [100, 300], 1_000_000),
    ]);
    const defaultProps = getPlannerChartYAxisProps([point(200, [100, 300])]);

    expect(props.domain).toEqual(defaultProps.domain);
    expect(props.domain?.[1]).toBeCloseTo(220);
  });

  it("includes cash flow in the domain when requested", () => {
    const props = getPlannerChartYAxisProps(
      [point(200, [100, 300], 1_000_000)],
      {
        includeCashFlow: true,
      }
    );

    expect(props.domain?.[1]).toBeCloseTo(1_100_000);
  });

  it("excludes negative cash flow from the domain", () => {
    const withNegative = getPlannerChartYAxisProps(
      [point(200, [100, 300], -1_000_000)],
      { includeCashFlow: true }
    );
    const withoutCashFlow = getPlannerChartYAxisProps([point(200, [100, 300])]);

    expect(withNegative.domain).toEqual(withoutCashFlow.domain);
    expect(withNegative.domain?.[0]).toBe(0);
  });

  it("uses the median and lower band for bottom and top", () => {
    const props = getPlannerChartYAxisProps([point(50, [-200, 5_000])]);
    expect(props.domain?.[0]).toBeCloseTo(-220);
    expect(props.domain?.[1]).toBeCloseTo(55);
  });

  it("produces ticks inside the domain", () => {
    const props = getPlannerChartYAxisProps([point(200, [100, 5_000])]);
    const [bottom, top] = props.domain ?? [0, 0];
    expect(props.ticks?.length).toBeGreaterThan(0);
    expect(props.ticks?.every((tick) => tick >= bottom && tick <= top)).toBe(
      true
    );
  });

  it("returns [0, 1] for all-zero data", () => {
    expect(getPlannerChartYAxisProps([point(0, [0, 0])]).domain).toEqual([
      0, 1,
    ]);
  });

  it("returns [0, 1] for empty data", () => {
    expect(() => getPlannerChartYAxisProps([])).not.toThrow();
    expect(getPlannerChartYAxisProps([]).domain).toEqual([0, 1]);
  });

  it("changes the unit at the thresholds", () => {
    const euros = getPlannerChartYAxisProps([point(1_500, [1_000, 2_000])]);
    const thousands = getPlannerChartYAxisProps([
      point(10_000, [9_000, 12_000]),
    ]);
    const millions = getPlannerChartYAxisProps([
      point(1_000_000, [900_000, 1_200_000]),
    ]);

    expect(euros.tickFormatter?.(1_500)).toBe(
      formatAxisValue(1_500, getAxisUnit(1_500))
    );
    expect(thousands.tickFormatter?.(11_000)).toBe(
      formatAxisValue(11_000, getAxisUnit(11_000))
    );
    expect(millions.tickFormatter?.(1_100_000)).toBe(
      formatAxisValue(1_100_000, getAxisUnit(1_100_000))
    );
  });
});
