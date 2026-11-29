import { screen, within } from "@testing-library/react";
import { getTestOrdersGroupedByAsset, getTestPortfolio } from "pt-domain";
import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { vi } from "vitest";
import { customRender, customWaitFor } from "../../testUtils/componentHelpers";
import { setUserData } from "../../testUtils/localStorage";
import { getPriceResponse, mockNetwork } from "../../testUtils/networkMock";
import WithdrawalPlanner from "./WithdrawalPlanner";

vi.mock("../charts/ChartContainer", () => ({
  ChartContainer: ({ children }: { children: ReactNode }) => (
    <div data-testid="chart-container">{children}</div>
  ),
}));

const portfolioName = "plannerPortfolio";

setUserData({
  portfolios: {
    [portfolioName]: getTestPortfolio({
      name: portfolioName,
      orders: getTestOrdersGroupedByAsset([
        {
          asset: "ABC",
          timestamp: "2020-01-01",
          sharePrice: 100,
          pieces: 100,
          orderFee: 0,
          taxes: 0,
        },
      ]),
    }),
  },
  assets: {
    ABC: { displayName: "ABC Corp", isin: "ABC", symbol: "ABC" },
  },
});

mockNetwork({
  prices: getPriceResponse("ABC", [
    [new Date("2020-01-01"), 100],
    [new Date("2020-02-01"), 110],
  ]),
});

const renderPlanner = () =>
  customRender({
    component: (
      <ResponsiveContainer width={800} height={400}>
        <WithdrawalPlanner portfolioNames={[portfolioName]} />
      </ResponsiveContainer>
    ),
  });

const getSimulateButton = () =>
  screen.getByRole("button", { name: "Simulate plan" });

const waitForSimulateEnabled = () =>
  customWaitFor(() => expect(getSimulateButton()).toBeEnabled());

const waitForResult = () =>
  screen.findByText(/of simulations fund the full plan/);

const getPlanEnd = () =>
  screen.getByText("At plan end").nextElementSibling?.textContent;

describe("WithdrawalPlanner", () => {
  it("prompts before the first simulation and disables the action until ready", async () => {
    renderPlanner();

    expect(getSimulateButton()).toBeDisabled();
    expect(
      screen.getByText("Set your assumptions, then select Simulate plan.")
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/of simulations fund the full plan/)
    ).not.toBeInTheDocument();

    await waitForSimulateEnabled();
  });

  it("shows the result after the simulate action", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();

    await user.click(getSimulateButton());

    expect(await waitForResult()).toBeInTheDocument();
    expect(screen.getByTestId("chart-container")).toBeInTheDocument();
  });

  it("renders the net contributions label in the chart legend", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();

    await user.click(getSimulateButton());

    expect(
      await screen.findByText("Net contributions (today's euros)")
    ).toHaveClass("recharts-legend-item-text");
  });

  it("presents an accumulation-only plan without withdrawal outcomes", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();

    await user.clear(screen.getByLabelText("Years in retirement"));
    await user.type(screen.getByLabelText("Years in retirement"), "0");
    await user.click(getSimulateButton());

    expect(
      await screen.findByRole("heading", { name: "Projected balance" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Projected balance at plan end")
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("chart-container")).queryByText("Retirement")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("At retirement")).not.toBeInTheDocument();
    expect(screen.queryByText("At plan end")).not.toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/of simulations fund the full plan/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/cannot cover the intended withdrawal/)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/ran out of money/)).not.toBeInTheDocument();
    expect(screen.queryByText(/de-risk at retirement/)).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-container")).toBeInTheDocument();
    expect(screen.getByText(/Based on .* simulations\./)).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Years in retirement"));
    await user.type(screen.getByLabelText("Years in retirement"), "20");

    expect(
      screen.getByRole("heading", { name: "Projected balance" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Projected balance at plan end")
    ).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
  });

  it("renders no result for a plan with both phases at zero", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();

    await user.clear(screen.getByLabelText("Years until retirement"));
    await user.type(screen.getByLabelText("Years until retirement"), "0");
    await user.clear(screen.getByLabelText("Years in retirement"));
    await user.type(screen.getByLabelText("Years in retirement"), "0");

    expect(await screen.findByText("Set at least one phase.")).toBeTruthy();
    expect(getSimulateButton()).toBeDisabled();
    expect(screen.queryByText("Projected balance")).not.toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
  });

  it("applies a changed confidence level on the next calculation", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();
    await user.click(getSimulateButton());

    expect(await waitForResult()).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Projected balance" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Median and 90% confidence interval, in today's money.")
    ).toBeInTheDocument();
    expect(screen.getByText("90% confidence interval")).toHaveClass(
      "recharts-legend-item-text"
    );

    await user.click(screen.getByRole("radio", { name: "68%" }));

    expect(
      screen.getByText("Median and 90% confidence interval, in today's money.")
    ).toBeInTheDocument();

    await user.click(getSimulateButton());

    expect(
      await screen.findByText(
        "Median and 68% confidence interval, in today's money."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("68% confidence interval")).toHaveClass(
      "recharts-legend-item-text"
    );
  });

  it("marks retirement at the phase boundary", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();
    await user.click(getSimulateButton());

    expect(await waitForResult()).toBeInTheDocument();
    expect(
      within(screen.getByTestId("chart-container")).getByText("Retirement")
    ).toBeInTheDocument();
  });

  it("hides the retirement marker when the accumulation phase is zero", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();

    await user.clear(screen.getByLabelText("Years until retirement"));
    await user.type(screen.getByLabelText("Years until retirement"), "0");
    await user.click(getSimulateButton());

    expect(await waitForResult()).toBeInTheDocument();
    expect(
      within(screen.getByTestId("chart-container")).queryByText("Retirement")
    ).not.toBeInTheDocument();
  });

  it("submits with Enter", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();
    const years = screen.getByLabelText("Years until retirement");

    await user.clear(years);
    await user.type(years, "2{Enter}");

    expect(await waitForResult()).toBeInTheDocument();
  });

  it("keeps the displayed result when inputs change", async () => {
    const { user } = renderPlanner();
    await waitForSimulateEnabled();
    await user.click(getSimulateButton());
    await waitForResult();

    const before = getPlanEnd();

    const inflation = screen.getByLabelText("Inflation");
    await user.clear(inflation);
    await user.type(inflation, "20");
    await user.tab();

    expect(getPlanEnd()).toBe(before);
  });
});
