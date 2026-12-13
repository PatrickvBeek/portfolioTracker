import { useState } from "react";
import { DEFAULT_INFLATION_RATE } from "../../hooks/inflation/inflationHooks";
import { Heading } from "../ui/Heading";
import {
  PLANNER_CONFIDENCE_LEVELS,
  type WithdrawalPlannerParameters,
  useWithdrawalPlanner,
} from "./WithdrawalPlanner.logic";
import { WithdrawalPlannerForm } from "./WithdrawalPlannerForm";
import { WithdrawalPlannerResult } from "./WithdrawalPlannerResult";
import { styles } from "./WithdrawalPlanner.styles";

const DEFAULT_PARAMETERS: WithdrawalPlannerParameters = {
  scenario: "market",
  accumulationYears: 10,
  decumulationYears: 20,
  monthlyContribution: null,
  monthlyWithdrawal: null,
  inflationRate: DEFAULT_INFLATION_RATE,
  confidenceLevel: PLANNER_CONFIDENCE_LEVELS["90"],
};

const WithdrawalPlanner = ({
  portfolioNames,
}: {
  portfolioNames: string[];
}) => {
  const [params, setParams] =
    useState<WithdrawalPlannerParameters>(DEFAULT_PARAMETERS);
  const {
    state,
    canSimulate,
    planStart,
    derivedContribution,
    scenarioDetails,
    isPortfolioScenarioAvailable,
    simulate,
  } = useWithdrawalPlanner(portfolioNames, params);

  const updateParameter = <K extends keyof WithdrawalPlannerParameters>(
    key: K,
    value: WithdrawalPlannerParameters[K]
  ) => setParams((prev) => ({ ...prev, [key]: value }));

  return (
    <div className={styles.container}>
      <Heading level="h1">Withdrawal Planner</Heading>
      <WithdrawalPlannerForm
        planStart={planStart}
        parameters={params}
        scenarioDetails={scenarioDetails}
        isPortfolioScenarioAvailable={isPortfolioScenarioAvailable}
        derivedMonthlyContribution={derivedContribution}
        canSimulate={canSimulate}
        onParameterChange={updateParameter}
        onSimulate={simulate}
      />
      <WithdrawalPlannerResult state={state} />
    </div>
  );
};

export default WithdrawalPlanner;
