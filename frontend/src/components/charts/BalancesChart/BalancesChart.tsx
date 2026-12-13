import { FC, useState } from "react";
import { Select } from "../../ui/Select";
import { ToggleGroup, ToggleItem } from "../../ui/ToggleGroup";
import { ChartRange } from "../chartRange.types";
import { ChartRangeSelector } from "../ChartRangeSelector";
import { Heading } from "../../ui/Heading";
import { styles } from "./BalancesChart.styles";
import { ProfitChart } from "./ProfitChart/ProfitChart";
import { TotalValueChart } from "./TotalValueChart/TotalValueChart";

type SubChart = FC<{ portfolioNames: string[]; range: ChartRange }>;

const SubChartComponents = {
  total: TotalValueChart,
  profitLoss: ProfitChart,
} satisfies Record<string, SubChart>;

type ViewMode = keyof typeof SubChartComponents;

const isViewMode = (value: string): value is ViewMode =>
  value in SubChartComponents;

export const PortfolioBalancesChart: FC<{ portfolioNames: string[] }> = ({
  portfolioNames,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>("total");
  const [range, setRange] = useState<ChartRange>("Max");

  const SubChart = SubChartComponents[viewMode];

  const handleSelect = (mode: ViewMode) => {
    setViewMode(mode);
  };

  const handleMobileChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (isViewMode(value)) {
      setViewMode(value);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.sectionBody}>
        <div className={styles.header}>
          <Heading level="section">Balances</Heading>
          <div className={styles.controls}>
            <ChartRangeSelector value={range} onChange={setRange} />
            <div className="md:hidden">
              <Select
                name="chart-view-mode"
                value={viewMode}
                onChange={handleMobileChange}
              >
                <option value="total">Total Value</option>
                <option value="profitLoss">Profit / Loss</option>
              </Select>
            </div>
            <div className="hidden md:inline-flex">
              <ToggleGroup aria-label="chart view mode">
                <ToggleItem
                  value="total"
                  selected={viewMode === "total"}
                  onSelect={handleSelect}
                  aria-label="total value"
                >
                  Total Value
                </ToggleItem>
                <ToggleItem
                  value="profitLoss"
                  selected={viewMode === "profitLoss"}
                  onSelect={handleSelect}
                  aria-label="profit/loss"
                >
                  Profit / Loss
                </ToggleItem>
              </ToggleGroup>
            </div>
          </div>
        </div>
        <SubChart portfolioNames={portfolioNames} range={range} />
      </div>
    </div>
  );
};
