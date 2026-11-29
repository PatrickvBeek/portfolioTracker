import {
  GbmParameters,
  Portfolio,
  WithdrawalForecastInput,
  WithdrawalForecastResult,
  annualizeGbmParameters,
  applyInflationDiscount,
  getGeometricBrownianMotionParams,
  getHistoryPointMapper,
  getTotalCashFlowAt,
  percentage2rel,
  runWithdrawalForecast,
} from "pt-domain";
import { useState } from "react";
import { addMonths } from "../../utility/dates";
import { useGetPortfoliosByNames } from "../../userDataContext";
import { useTimeWeightedReturnHistory } from "../charts/chartHooks";
import {
  useCashFlow,
  useMarketValue,
  usePortfolioAge,
} from "../Portfolios/PortfolioSummary/PortfolioSummary.logic";
import {
  WithdrawalPlannerChartData,
  buildPlannerChartData,
} from "./WithdrawalPlannerChart.logic";

export const MAX_PLAN_YEARS = 60;
export const MAX_MONTHLY_WITHDRAWAL = 10_000;
export const SIMULATION_COUNT = 1000;

export const PLANNER_CONFIDENCE_LEVELS = {
  "50": 50,
  "68": 68,
  "90": 90,
} as const;

export type PlannerConfidenceLevel =
  (typeof PLANNER_CONFIDENCE_LEVELS)[keyof typeof PLANNER_CONFIDENCE_LEVELS];

export type ReturnScenario = "market" | "portfolio";

export interface ScenarioDetails {
  params: GbmParameters;
  displayInfo: {
    name: string;
    description: string;
    annualReturnPercent: number;
    annualVolatilityPercent: number;
  };
}

export interface WithdrawalPlannerParameters {
  scenario: ReturnScenario;
  accumulationYears: number;
  decumulationYears: number;
  monthlyContribution: number | null;
  monthlyWithdrawal: number | null;
  inflationRate: number;
  confidenceLevel: PlannerConfidenceLevel;
}

export interface WithdrawalResultSummary {
  ruinedCount: number;
  simulationCount: number;
  atRetirement: number;
  atPlanEnd: number;
}

export interface WithdrawalPlannerResultData {
  hasWithdrawalPhase: boolean;
  retirementTimestamp?: number;
  summary: WithdrawalResultSummary;
  chartData: WithdrawalPlannerChartData;
}

interface SubmittedWithdrawalPlan {
  status: "ready";
  scenario: ReturnScenario;
  confidenceLevel: PlannerConfidenceLevel;
  inflationRate: number;
  result: WithdrawalPlannerResultData;
}

export type WithdrawalPlannerResultState =
  | { status: "idle" }
  | { status: "error" }
  | { status: "unavailable" }
  | SubmittedWithdrawalPlan;

export interface WithdrawalPlannerHookResult {
  state: WithdrawalPlannerResultState;
  canSimulate: boolean;
  planStart: number;
  derivedContribution: number | undefined;
  scenarioDetails: ScenarioDetails | undefined;
  isPortfolioScenarioAvailable: boolean;
  simulate: () => void;
}

type PlanReadiness =
  | { status: "loading" }
  | { status: "error" }
  | { status: "unavailable" }
  | { status: "ready"; startingValue: number; gbm: GbmParameters };

const MU_MARKET = 0.00721;
const SIGMA_MARKET = 0.044;
const CONTRIBUTION_ROUNDING_STEP = 50;

const MARKET_SCENARIO = {
  params: { mu: MU_MARKET, sigma: SIGMA_MARKET },
  name: "Market (S&P 500)",
  description: "Based on historical S&P 500 performance since 1985",
} as const;

export const SCENARIO_DISPLAY_NAMES: Record<ReturnScenario, string> = {
  market: MARKET_SCENARIO.name,
  portfolio: "Your Portfolio",
};

const describeScenario = (
  params: GbmParameters,
  name: string,
  description: string
): ScenarioDetails => ({
  params,
  displayInfo: {
    name,
    description,
    ...annualizeGbmParameters(params),
  },
});

export const getScenarioDetails = (
  scenario: ReturnScenario,
  portfolioGbmParams: GbmParameters | undefined
): ScenarioDetails | undefined => {
  if (scenario === "market") {
    return describeScenario(
      MARKET_SCENARIO.params,
      SCENARIO_DISPLAY_NAMES.market,
      MARKET_SCENARIO.description
    );
  }

  if (portfolioGbmParams) {
    return describeScenario(
      portfolioGbmParams,
      SCENARIO_DISPLAY_NAMES.portfolio,
      "Based on your portfolio's historical performance"
    );
  }

  return undefined;
};

const levelToPercentiles = (
  level: PlannerConfidenceLevel
): [number, number] => [50 - level / 2, 50 + level / 2];

export const deriveMonthlyContribution = (
  cashFlow: number,
  portfolioAgeYears: number
): number | undefined => {
  if (
    !Number.isFinite(cashFlow) ||
    !Number.isFinite(portfolioAgeYears) ||
    portfolioAgeYears <= 0
  ) {
    return undefined;
  }

  const monthlyAverage = cashFlow / portfolioAgeYears / 12;
  return Math.max(
    0,
    CONTRIBUTION_ROUNDING_STEP *
      Math.round(monthlyAverage / CONTRIBUTION_ROUNDING_STEP)
  );
};

const toMonths = (years: number): number => Math.round(years * 12);

const getRealNetContributions = (
  portfolios: Portfolio[],
  planStart: number,
  inflationRate: number
): number =>
  portfolios.reduce(
    (total, portfolio) =>
      total + getTotalCashFlowAt(portfolio, planStart, inflationRate),
    0
  );

const hasPositivePhase = (
  accumulationYears: number,
  decumulationYears: number
): boolean => toMonths(accumulationYears) + toMonths(decumulationYears) > 0;

const resolvePlanReadiness = (input: {
  isLoading: boolean;
  isMarketValueError: boolean;
  marketValue: number | undefined;
  hasPortfolios: boolean;
  gbm: GbmParameters | undefined;
}): PlanReadiness => {
  if (input.isLoading) {
    return { status: "loading" };
  }
  if (
    input.isMarketValueError ||
    input.marketValue === undefined ||
    !Number.isFinite(input.marketValue)
  ) {
    return { status: "error" };
  }
  if (!input.hasPortfolios || input.gbm === undefined) {
    return { status: "unavailable" };
  }

  return {
    status: "ready",
    startingValue: input.marketValue,
    gbm: input.gbm,
  };
};

const buildForecastInput = (
  parameters: WithdrawalPlannerParameters,
  startingValue: number,
  gbm: GbmParameters,
  derivedContribution: number | undefined
): WithdrawalForecastInput => ({
  mu: gbm.mu,
  sigma: gbm.sigma,
  startingValue,
  simulationCount: SIMULATION_COUNT,
  accumulationMonths: toMonths(parameters.accumulationYears),
  decumulationMonths: toMonths(parameters.decumulationYears),
  monthlyContribution:
    parameters.monthlyContribution ?? derivedContribution ?? 0,
  monthlyWithdrawal: parameters.monthlyWithdrawal ?? derivedContribution ?? 0,
  annualInflationRate: parameters.inflationRate,
});

const buildResult = (
  forecast: WithdrawalForecastResult,
  forecastInput: WithdrawalForecastInput,
  startingValue: number,
  planStart: number,
  startingCashFlow: number
): WithdrawalPlannerResultData => {
  const discounted = applyInflationDiscount(
    forecast,
    forecastInput.annualInflationRate
  );
  const median = discounted.median;
  const atRetirement =
    forecastInput.accumulationMonths === 0
      ? startingValue
      : median[forecastInput.accumulationMonths - 1];

  const hasWithdrawalPhase = forecastInput.decumulationMonths > 0;
  const retirementTimestamp =
    forecastInput.accumulationMonths > 0 && hasWithdrawalPhase
      ? addMonths(planStart, forecastInput.accumulationMonths).getTime()
      : undefined;

  return {
    hasWithdrawalPhase,
    retirementTimestamp,
    summary: {
      ruinedCount: forecast.ruinedCount,
      simulationCount: forecastInput.simulationCount,
      atRetirement,
      atPlanEnd: median[median.length - 1],
    },
    chartData: buildPlannerChartData(discounted, planStart, startingCashFlow),
  };
};

const computeResult = (
  parameters: WithdrawalPlannerParameters,
  readiness: { startingValue: number; gbm: GbmParameters },
  derivedContribution: number | undefined,
  planStart: number,
  startingCashFlow: number
): WithdrawalPlannerResultData => {
  const forecastInput = buildForecastInput(
    parameters,
    readiness.startingValue,
    readiness.gbm,
    derivedContribution
  );
  const forecast = runWithdrawalForecast(forecastInput, {
    confidencePercentiles: levelToPercentiles(parameters.confidenceLevel),
  });

  return buildResult(
    forecast,
    forecastInput,
    readiness.startingValue,
    planStart,
    startingCashFlow
  );
};

const resolveDisplayState = (
  readiness: PlanReadiness
): WithdrawalPlannerResultState => {
  if (readiness.status === "error") {
    return { status: "error" };
  }
  if (readiness.status === "unavailable") {
    return { status: "unavailable" };
  }

  return { status: "idle" };
};

export const useWithdrawalPlanner = (
  portfolioNames: string[],
  parameters: WithdrawalPlannerParameters
): WithdrawalPlannerHookResult => {
  const [planStart] = useState(() => Date.now());
  const [submitted, setSubmitted] = useState<SubmittedWithdrawalPlan | null>(
    null
  );
  const portfolios = useGetPortfoliosByNames(portfolioNames);
  const marketValueQuery = useMarketValue(portfolioNames);
  const cashFlow = useCashFlow(portfolioNames);
  const portfolioAge = usePortfolioAge(portfolioNames);
  const derivedContribution = deriveMonthlyContribution(cashFlow, portfolioAge);
  const twrHistory = useTimeWeightedReturnHistory(portfolioNames, "Max");
  const portfolioScenarioParams = getGeometricBrownianMotionParams(
    (twrHistory?.data ?? []).map(getHistoryPointMapper(percentage2rel))
  );
  const scenarioDetails = getScenarioDetails(
    parameters.scenario,
    portfolioScenarioParams
  );
  const { data: marketValue, isLoading, isError } = marketValueQuery;

  const readiness = resolvePlanReadiness({
    isLoading,
    isMarketValueError: isError,
    marketValue,
    hasPortfolios: portfolios.length > 0,
    gbm: scenarioDetails?.params,
  });

  const canSimulate =
    readiness.status === "ready" &&
    hasPositivePhase(
      parameters.accumulationYears,
      parameters.decumulationYears
    );

  const simulate = () => {
    if (!canSimulate || readiness.status !== "ready") {
      return;
    }

    setSubmitted({
      status: "ready",
      scenario: parameters.scenario,
      confidenceLevel: parameters.confidenceLevel,
      inflationRate: parameters.inflationRate,
      result: computeResult(
        parameters,
        readiness,
        derivedContribution,
        planStart,
        getRealNetContributions(portfolios, planStart, parameters.inflationRate)
      ),
    });
  };

  return {
    state: submitted ?? resolveDisplayState(readiness),
    canSimulate,
    planStart,
    derivedContribution,
    scenarioDetails,
    isPortfolioScenarioAvailable: portfolioScenarioParams !== undefined,
    simulate,
  };
};
