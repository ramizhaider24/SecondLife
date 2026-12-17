package ca.secondlife.app;

import ca.secondlife.Fx;
import ca.secondlife.analysis.Analyzer;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.BlobStore;
import ca.secondlife.infra.Cache;
import ca.secondlife.store.Repository;
import java.time.Clock;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class AppConfig {
    @Bean
    MarketData marketData(Repository repository, Cache cache) {
        return new MarketData(repository, cache);
    }

    @Bean
    AnalysisService analysisService(Analyzer analyzer, Repository repository, MarketData market,
                                    MeterRegistry metrics) {
        return new AnalysisService(analyzer, repository, market, metrics);
    }

    @Bean
    MarketPrices marketPrices(MarketData market, Clock clock) {
        return new MarketPrices(market, clock);
    }

    @Bean
    Portfolio portfolio(MarketData market, Clock clock) {
        return new Portfolio(market, clock);
    }

    @Bean
    Watchlist watchlist(Repository repository, MarketPrices prices, AnalysisService analysis, Clock clock) {
        return new Watchlist(repository, prices, analysis, clock);
    }

    @Bean
    Images images(Repository repository, BlobStore blobs, ProductCatalog catalog, Clock clock,
                  AnalyticsClient analytics) {
        return new Images(repository, blobs, catalog, analytics, clock);
    }

    @Bean
    AnalyticsClient analyticsClient(@Value("${secondlife.analytics-url}") String url) {
        return new AnalyticsClient(url);
    }

    @Bean
    ComparableImport comparableImport(ProductCatalog catalog, Fx fx) {
        return new ComparableImport(catalog, fx);
    }
}
