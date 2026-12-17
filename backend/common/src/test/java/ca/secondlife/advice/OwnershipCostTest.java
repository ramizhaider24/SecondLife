package ca.secondlife.advice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class OwnershipCostTest {
    private final OwnershipCost.Usage usage = new OwnershipCost.Usage(2, 4, 0.10);

    @Test
    void addsEnergyAndRepairsAndSubtractsResale() {
        var r = OwnershipCost.of(new OwnershipCost.Option("used", 400, 250, 0, 0.1, 400, 0), usage);
        // 0.25 kW x 4 h x 365 x 2 x $0.10 = 73; repairs 2 x 0.1 x 400 = 80; no depreciation
        assertThat(r.netCostCad()).isEqualTo(400 + 73 + 80 - 400);
        assertThat(r.worstCaseCad()).isEqualTo(873);
        assertThat(r.lines()).filteredOn(l -> !l.estimate()).extracting(OwnershipCost.Line::label)
                .containsExactly("Purchase price");
    }

    @Test
    void warrantyRemovesRepairRisk() {
        var r = OwnershipCost.of(new OwnershipCost.Option("new", 800, 0, 36, 0.1, 800, 0.02), usage);
        assertThat(r.lines().get(2).amountCad()).isZero();
        assertThat(r.worstCaseCad()).isEqualTo(800);
        assertThat(r.resaleCad()).isBetween(400.0, 600.0);
    }

    @Test
    void rejectsNonsense() {
        assertThatThrownBy(() -> new OwnershipCost.Option("x", -1, 0, 0, 0, 0, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new OwnershipCost.Option("x", 1, 0, 0, 2, 0, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new OwnershipCost.Usage(0, 1, 1)).isInstanceOf(IllegalArgumentException.class);
    }
}
