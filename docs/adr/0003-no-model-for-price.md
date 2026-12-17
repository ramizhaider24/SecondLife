# ADR 3: Explainable comparables valuation, not a learned price model
**Status:** accepted. **Context:** there is no lawful free dataset of used-sale prices to train on.
**Decision:** weighted median of recency-weighted comparables with MAD outlier removal and explicit condition
adjustments. Forecasting uses a robust trend checked against a naive baseline by backtest.
**Consequences:** every number can be explained and nothing is learned from invented data. Adjustment factors are
hand-set heuristics that have not been validated against real sales.
