package ca.secondlife.advice;

import java.util.ArrayList;
import java.util.List;

/** Total cost of ownership. Only the purchase price is known; every other line is an estimate. */
public final class OwnershipCost {

    public record Option(String label, double priceCad, double watts, int warrantyMonths,
                         double annualFailureProbability, double repairCostCad, double monthlyDepreciation) {
        public Option {
            if (priceCad < 0 || watts < 0 || warrantyMonths < 0 || repairCostCad < 0) {
                throw new IllegalArgumentException("costs, watts and warranty cannot be negative");
            }
            if (annualFailureProbability < 0 || annualFailureProbability > 1
                    || monthlyDepreciation < 0 || monthlyDepreciation >= 1) {
                throw new IllegalArgumentException("probability and depreciation must be between 0 and 1");
            }
        }
    }

    public record Usage(double years, double hoursPerDay, double pricePerKwh) {
        public Usage {
            if (years <= 0 || years > 20 || hoursPerDay < 0 || hoursPerDay > 24 || pricePerKwh < 0) {
                throw new IllegalArgumentException("ownership period or usage is out of range");
            }
        }
    }

    public record Line(String label, double amountCad, boolean estimate) {
    }

    public record Result(String label, List<Line> lines, double resaleCad, double netCostCad,
                         double worstCaseCad) {
    }

    private OwnershipCost() {
    }

    public static Result of(Option option, Usage usage) {
        double energy = option.watts() / 1000 * usage.hoursPerDay() * 365 * usage.years() * usage.pricePerKwh();
        double uncoveredYears = Math.max(0, usage.years() - option.warrantyMonths() / 12.0);
        double repairs = uncoveredYears * option.annualFailureProbability() * option.repairCostCad();
        double resale = option.priceCad() * Math.pow(1 - option.monthlyDepreciation(), usage.years() * 12);
        List<Line> lines = new ArrayList<>();
        lines.add(new Line("Purchase price", round(option.priceCad()), false));
        lines.add(new Line("Electricity", round(energy), true));
        lines.add(new Line("Expected repairs outside warranty", round(repairs), true));
        lines.add(new Line("Resale value recovered", -round(resale), true));
        double net = option.priceCad() + energy + repairs - resale;
        // Replacement scenario: the item fails outside warranty, is replaced at full price and has no resale.
        double worst = option.priceCad() * (uncoveredYears > 0 ? 2 : 1) + energy;
        return new Result(option.label(), lines, round(resale), round(net), round(worst));
    }

    private static double round(double v) {
        return Math.round(v * 100) / 100.0;
    }
}
