# Postmortem: valuation depended on the order of comparables

**Found by:** the jqwik property `orderOfComparablesDoesNotMatter` (20.00 against 20.01).
**Impact:** the same data could produce values one cent apart. No users.
**Cause:** equal prices with different weights, and floating-point sums, were processed in storage order.
**Fix:** `ValuationEngine` sorts comparables canonically before doing anything else. The test is unchanged.
**Lesson:** the property tests had not been running at all until the class was renamed to match Surefire's pattern.
