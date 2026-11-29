import * as Collapsible from "@radix-ui/react-collapsible";
import { ChevronDown, Info } from "lucide-react";
import { asLocaleEuro } from "../charts/chartUtils";
import { ChartContainer } from "../charts/ChartContainer";
import {
  ForecastChartBody,
  type ForecastChartLabels,
} from "../charts/ForecastChartBody";
import {
  SCENARIO_DISPLAY_NAMES,
  type ForecastScenario,
} from "../charts/forecastScenario.logic";
import {
  FORECAST_SIMULATION_COUNT,
  type ForecastConfidenceLevel,
} from "../charts/forecastChartUtils";
import {
  type WithdrawalPlannerResultData,
  type WithdrawalPlannerResultState,
  type WithdrawalResultSummary,
} from "./WithdrawalPlanner.logic";
import { styles } from "./WithdrawalPlanner.styles";

type WithdrawalPlannerResultProps = {
  state: WithdrawalPlannerResultState;
};

type WithdrawalSummaryProps = {
  summary: WithdrawalResultSummary;
  scenario: ForecastScenario;
  hasWithdrawalPhase: boolean;
};

type SuccessView = {
  successPercent: number;
  outcomeText: string;
  successLabel: string;
  ruinLabel: string;
  outcomeNote: string;
  showRuinNote: boolean;
};

type SimulationNotes = {
  simulationNote: string;
  assumptionNote: string;
};

type BalanceCheckpoint = {
  label: string;
  value: string;
};

const describeProbability = (probability: number, percent: number): string => {
  if (probability > 0 && percent === 0) {
    return "<1%";
  }
  if (probability < 1 && percent === 100) {
    return ">99%";
  }

  return `${percent}%`;
};

const roundsToZero = (value: number): boolean => Math.round(value) === 0;

const formatEuroAmount = (value: number): string =>
  roundsToZero(value) ? "€0" : asLocaleEuro(value, 0);

const buildRuinSentence = (
  summary: Pick<WithdrawalResultSummary, "ruinedCount" | "simulationCount">
): string => {
  if (summary.ruinedCount === 0) {
    return "No simulation ran out of money.";
  }
  if (summary.ruinedCount >= summary.simulationCount) {
    return "All simulations ran out of money.";
  }

  const oneIn = Math.round(summary.simulationCount / summary.ruinedCount);

  return `About 1 in ${oneIn} simulations cannot cover the intended withdrawal.`;
};

const buildSuccessView = (summary: WithdrawalResultSummary): SuccessView => {
  const successProbability = 1 - summary.ruinedCount / summary.simulationCount;
  const successPercent = Math.round(successProbability * 100);
  const ruinPercent = 100 - successPercent;
  const successLabel = describeProbability(successProbability, successPercent);

  return {
    successPercent,
    outcomeText: `${successLabel} of simulations fund the full plan`,
    successLabel,
    ruinLabel: describeProbability(1 - successProbability, ruinPercent),
    outcomeNote: buildRuinSentence(summary),
    showRuinNote: roundsToZero(summary.atPlanEnd),
  };
};

const buildSimulationNotes = (
  summary: WithdrawalResultSummary,
  scenario: ForecastScenario
): SimulationNotes => ({
  simulationNote: `Based on ${summary.simulationCount.toLocaleString()} simulations.`,
  assumptionNote: `Based on ${scenario} return assumptions.`,
});

const buildBalanceCheckpoints = (
  summary: WithdrawalResultSummary,
  hasWithdrawalPhase: boolean
): BalanceCheckpoint[] =>
  hasWithdrawalPhase
    ? [
        {
          label: "At retirement",
          value: formatEuroAmount(summary.atRetirement),
        },
        { label: "At plan end", value: formatEuroAmount(summary.atPlanEnd) },
      ]
    : [
        {
          label: "Projected balance at plan end",
          value: formatEuroAmount(summary.atPlanEnd),
        },
      ];

const buildAssumptionItems = ({
  hasWithdrawalPhase,
  scenario,
  inflationRate,
}: {
  hasWithdrawalPhase: boolean;
  scenario: ForecastScenario;
  inflationRate: number;
}): string[] => {
  const inflationPercent = Number((inflationRate * 100).toFixed(2));
  const items = [
    "Returns follow geometric Brownian motion.",
    `Return and volatility come from the selected scenario: ${SCENARIO_DISPLAY_NAMES[scenario]}.`,
    `Each forecast uses ${FORECAST_SIMULATION_COUNT.toLocaleString()} simulations.`,
  ];

  if (hasWithdrawalPhase) {
    items.push("The allocation stays constant in both phases.");
  }

  items.push("The projection ignores taxes, fees, and fund costs.");

  if (hasWithdrawalPhase) {
    items.push(
      `Withdrawals rise by ${inflationPercent}% per year with inflation. All displayed balances are in today's money.`
    );
    items.push(
      "Ruin occurs in the first withdrawal month where the balance before the withdrawal is below the intended withdrawal."
    );
  } else {
    items.push("All displayed balances are in today's money.");
  }

  return items;
};

function AssumptionsBlock({
  hasWithdrawalPhase,
  scenario,
  inflationRate,
}: {
  hasWithdrawalPhase: boolean;
  scenario: ForecastScenario;
  inflationRate: number;
}) {
  const items = buildAssumptionItems({
    hasWithdrawalPhase,
    scenario,
    inflationRate,
  });

  return (
    <Collapsible.Root className={styles.assumptions}>
      <Collapsible.Trigger asChild>
        <button type="button" className={styles.assumptionsTrigger}>
          Assumptions and method
          <ChevronDown className={styles.assumptionsIcon} aria-hidden={true} />
        </button>
      </Collapsible.Trigger>
      <Collapsible.Content className={styles.assumptionsContent}>
        <ul className={styles.assumptionsList}>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

const BalanceMetric = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col gap-1">
    <dt className={styles.metricLabel}>{label}</dt>
    <dd className={styles.metricValue}>{value}</dd>
  </div>
);

function WithdrawalSummary({
  summary,
  scenario,
  hasWithdrawalPhase,
}: WithdrawalSummaryProps) {
  const notes = buildSimulationNotes(summary, scenario);
  const checkpoints = buildBalanceCheckpoints(summary, hasWithdrawalPhase);
  const success = hasWithdrawalPhase ? buildSuccessView(summary) : undefined;

  return (
    <div className="flex flex-col gap-3">
      {success && (
        <>
          <h2 className={styles.headline}>{success.outcomeText}</h2>
          <div
            className={styles.meter}
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={success.successPercent}
            aria-label="Share of simulations that fund the full plan"
            aria-valuetext={success.outcomeText}
          >
            <div
              className={styles.meterSuccess}
              data-testid="meter-success"
              style={{ width: `${success.successPercent}%` }}
            />
            <div className={styles.meterRuin} data-testid="meter-ruin" />
          </div>
          <div className={styles.meterLabels}>
            <span>success {success.successLabel}</span>
            <span>ruin {success.ruinLabel}</span>
          </div>
          <p className={styles.bodyText}>{success.outcomeNote}</p>
        </>
      )}
      <dl className="grid grid-cols-2 gap-4">
        {checkpoints.map((checkpoint) => (
          <BalanceMetric
            key={checkpoint.label}
            label={checkpoint.label}
            value={checkpoint.value}
          />
        ))}
      </dl>
      {success?.showRuinNote && (
        <p className={styles.ruinNote}>
          The median simulation is ruined before the plan ends.
        </p>
      )}
      <p className={styles.note}>{notes.simulationNote}</p>
      <p className={styles.headlineMuted}>{notes.assumptionNote}</p>
    </div>
  );
}

function ResultContent({
  result,
  scenario,
  confidenceLevel,
  inflationRate,
}: {
  result: WithdrawalPlannerResultData;
  scenario: ForecastScenario;
  confidenceLevel: ForecastConfidenceLevel;
  inflationRate: number;
}) {
  const chartLabels: ForecastChartLabels = {
    band: `${confidenceLevel}% confidence interval`,
    median: "Median balance",
    cashFlow: "Net contributions (today's euros)",
  };

  return (
    <>
      <WithdrawalSummary
        summary={result.summary}
        scenario={scenario}
        hasWithdrawalPhase={result.hasWithdrawalPhase}
      />
      {result.chartData.length > 0 && (
        <>
          <div className="flex flex-col gap-1">
            <h3 className={styles.chartTitle}>Projected balance</h3>
            <p className={styles.chartSubtitle}>
              Median and {confidenceLevel}% confidence interval, in today's
              money.
            </p>
          </div>
          <ChartContainer isLoading={false}>
            <ForecastChartBody
              data={result.chartData}
              labels={chartLabels}
              retirementTimestamp={result.retirementTimestamp}
            />
          </ChartContainer>
          {result.hasWithdrawalPhase && (
            <div className={styles.info}>
              <Info className={styles.infoIcon} aria-hidden={true} />
              <span>
                This forecast assumes the same allocation throughout. If you
                plan to de-risk at retirement, ruin risk may be higher than
                shown.
              </span>
            </div>
          )}
        </>
      )}
      <AssumptionsBlock
        hasWithdrawalPhase={result.hasWithdrawalPhase}
        scenario={scenario}
        inflationRate={inflationRate}
      />
    </>
  );
}

export function WithdrawalPlannerResult({
  state,
}: WithdrawalPlannerResultProps) {
  return (
    <div className={styles.sectionCard}>
      <div className={styles.sectionBody}>
        <div className="flex flex-col gap-4">
          {state.status === "idle" && (
            <p className={styles.headlineMuted}>
              Set your assumptions, then select Simulate plan.
            </p>
          )}

          {state.status === "error" && (
            <p className={styles.errorText} role="alert">
              Could not load the current portfolio value.
            </p>
          )}

          {state.status === "unavailable" && (
            <p className={styles.headlineMuted}>
              Portfolio historical data insufficient for analysis.
            </p>
          )}

          {state.status === "ready" && (
            <ResultContent
              result={state.result}
              scenario={state.scenario}
              confidenceLevel={state.confidenceLevel}
              inflationRate={state.inflationRate}
            />
          )}
        </div>
      </div>
    </div>
  );
}
