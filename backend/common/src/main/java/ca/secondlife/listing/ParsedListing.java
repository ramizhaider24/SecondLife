package ca.secondlife.listing;

import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import java.util.List;
import java.util.Map;

/** What could be extracted from listing text. Every value here is seller-reported or inferred. */
public record ParsedListing(Double price, String currency, boolean currencyInferred, Grade grade,
                            Integer warrantyMonths, List<String> accessories, Map<String, Finding> findings,
                            Integer batteryHealthPct, List<String> signals) {
}
