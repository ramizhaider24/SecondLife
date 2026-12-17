package ca.secondlife.app;

import ca.secondlife.Fx;
import ca.secondlife.analysis.Analyzer;
import ca.secondlife.catalog.ProductCatalog;
import ca.secondlife.infra.Cache;
import ca.secondlife.store.Repository;
import io.micrometer.core.instrument.MeterRegistry;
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
    ComparableImport comparableImport(ProductCatalog catalog, Fx fx) {
        return new ComparableImport(catalog, fx);
    }
}
