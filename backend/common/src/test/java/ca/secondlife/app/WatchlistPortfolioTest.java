package ca.secondlife.app;

import static ca.secondlife.TestData.CATALOG;
import static ca.secondlife.TestData.CLOCK;
import static ca.secondlife.TestData.RTX_3080;
import static ca.secondlife.TestData.obs;
import static org.assertj.core.api.Assertions.assertThat;

import ca.secondlife.condition.Condition;
import ca.secondlife.condition.Grade;
import ca.secondlife.infra.InMemoryCache;
import ca.secondlife.store.InMemoryStore;
import ca.secondlife.store.Repository;
import ca.secondlife.valuation.Observation;
import ca.secondlife.valuation.Valuation;
import java.util.List;
import org.junit.jupiter.api.Test;

class WatchlistPortfolioTest {
    private final Repository repository = new Repository(new InMemoryStore());
    private final MarketData market = new MarketData(repository, new InMemoryCache(CLOCK));
    private final Watchlist watchlist = new Watchlist(repository, new MarketPrices(market, CLOCK), null, CLOCK);

    private void prices(double... values) {
        for (int i = 0; i < values.length; i++) {
            market.add(obs("p" + values[i] + i, values[i], i + 1));
        }
    }

    @Test
    void alertsOnceWhenTheTypicalPriceReachesTheTarget() {
        repository.saveUser("WATCH", "w", new Watchlist.Watch("w", RTX_3080, null, 450.0,
                Observation.Dataset.REAL, null, null, CLOCK.instant(), List.of()));
        assertThat(watchlist.refresh()).isZero(); // no prices yet: nothing to claim
        prices(400, 410, 420);
        assertThat(watchlist.refresh()).isEqualTo(1);
        assertThat(watchlist.refresh()).isZero();
        assertThat(watchlist.list().getFirst().lastPriceCad()).isEqualTo(410);
        assertThat(watchlist.list().getFirst().history()).hasSize(1);
    }

    @Test
    void newComparablesAreVisibleDespiteTheCache() {
        prices(400);
        assertThat(market.ofAll(List.of(RTX_3080)).get(RTX_3080)).hasSize(1);
        market.add(obs("later", 500, 2));
        assertThat(market.ofAll(List.of(RTX_3080)).get(RTX_3080)).hasSize(2);
        assertThat(market.observations(RTX_3080)).hasSize(2);
    }

    @Test
    void sellingAdviceStatesOnlyWhatWasCheckedAndPricesOnlyWithEvidence() {
        var portfolio = new Portfolio(market, CLOCK);
        var product = CATALOG.require(RTX_3080);
        Condition good = Condition.of(Grade.GOOD);
        Valuation none = portfolio.value(product, good, Observation.Dataset.REAL);
        assertThat(portfolio.sellingAdvice(product, good, none).listPriceCad()).isNull();
        prices(400, 410, 420);
        Valuation some = portfolio.value(product, good, Observation.Dataset.REAL);
        var advice = portfolio.sellingAdvice(product, good, some);
        assertThat(advice.listPriceCad()).isGreaterThan(advice.minimumCad());
        assertThat(advice.description()).contains("Condition: good").doesNotContain("Checked:");
    }
}
