package ca.secondlife.listing;

import ca.secondlife.condition.CheckState;
import ca.secondlife.condition.Finding;
import ca.secondlife.condition.Grade;
import ca.secondlife.condition.Provenance;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Deterministic extraction of price, condition and warning signals from listing text. */
public final class ListingParser {
    private static final Pattern PRICE = Pattern.compile(
            "(?<![\\w.])(C\\$|CA\\$|CAD\\s?\\$?|US\\s?\\$|USD\\s?\\$?|\\$|€|£)\\s?(\\d{1,3}(?:,\\d{3})+|\\d+)(\\.\\d{2})?"
                    + "|(?<![\\w.$])(\\d{2,5})(\\.\\d{2})?\\s?(CAD|USD|dollars|obo)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOT_ASKING = Pattern.compile(
            "(paid|retail|msrp|originally|bought (it )?for|new for|worth|deposit|shipping)\\W{0,12}$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern WARRANTY = Pattern.compile(
            "(\\d{1,2})\\s*(month|mo|year|yr)s?\\b[^.\\n]{0,25}?warranty|warranty[^.\\n]{0,25}?(\\d{1,2})\\s*(month|mo|year|yr)s?\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern BATTERY = Pattern.compile(
            "battery(?: health)?\\s*(?:is|at|:|-)?\\s*(\\d{2,3})\\s?%", Pattern.CASE_INSENSITIVE);

    public ParsedListing parse(String text) {
        String t = text == null ? "" : text;
        String lower = t.toLowerCase(Locale.ROOT);

        Double price = null;
        String currency = "CAD";
        boolean inferred = true;
        Matcher m = PRICE.matcher(t);
        while (m.find()) {
            if (NOT_ASKING.matcher(t.substring(Math.max(0, m.start() - 30), m.start())).find()) {
                continue;
            }
            String symbol = m.group(1) != null ? m.group(1).toUpperCase(Locale.ROOT).replace(" ", "")
                    : m.group(6).toUpperCase(Locale.ROOT);
            String number = m.group(2) != null ? m.group(2) : m.group(4);
            price = Double.parseDouble(number.replace(",", ""));
            if (symbol.startsWith("US")) {
                currency = "USD";
                inferred = false;
            } else if (symbol.startsWith("C")) {
                inferred = false;
            } else if (symbol.equals("€")) {
                currency = "EUR";
                inferred = false;
            } else if (symbol.equals("£")) {
                currency = "GBP";
                inferred = false;
            }
            break;
        }

        Grade grade = Grade.UNKNOWN;
        if (has(lower, "for parts|not working|doesn'?t (work|boot|post)|dead card|as parts")) {
            grade = Grade.FOR_PARTS;
        } else if (has(lower, "brand new|bnib|sealed|never opened|unopened")) {
            grade = Grade.NEW_SEALED;
        } else if (has(lower, "like new|mint|open box|barely used|excellent")) {
            grade = Grade.LIKE_NEW;
        } else if (has(lower, "fair condition|some (scratches|wear|scuffs)|cosmetic (damage|wear)")) {
            grade = Grade.FAIR;
        } else if (has(lower, "poor condition|heavily used|rough shape|damaged")) {
            grade = Grade.POOR;
        } else if (has(lower, "good (condition|shape)|works (great|perfectly|well|fine)|gently used")) {
            grade = Grade.GOOD;
        }

        Integer warranty = null;
        if (has(lower, "no (longer (under )?)?warranty|warranty (has )?expired|out of warranty")) {
            warranty = 0;
        } else {
            Matcher w = WARRANTY.matcher(t);
            if (w.find()) {
                String n = w.group(1) != null ? w.group(1) : w.group(3);
                String unit = w.group(2) != null ? w.group(2) : w.group(4);
                warranty = Integer.parseInt(n) * (unit.toLowerCase(Locale.ROOT).startsWith("y") ? 12 : 1);
            }
        }

        List<String> accessories = new ArrayList<>();
        if (has(lower, "(original |with |incl\\w* )box|box included|in (the )?original packaging")) {
            accessories.add("original box");
        }
        if (has(lower, "receipt|proof of purchase|invoice")) {
            accessories.add("receipt");
        }

        Map<String, Finding> findings = new LinkedHashMap<>();
        fault(findings, lower, "fans", "fan[s]? (is |are )?(broken|noisy|rattl\\w+|grinding|dead|not spinning)|bad fan");
        fault(findings, lower, "artifacts", "artifact(s|ing)|screen (tearing|flickers)");
        fault(findings, lower, "stability", "crashes|unstable|driver (errors|resets)|black screens?");
        fault(findings, lower, "screen", "cracked (screen|display|glass)|dead pixels?|burn[- ]in");
        fault(findings, lower, "activationLock", "icloud lock(ed)?|activation lock(ed)?|google lock(ed)?|frp lock");
        fault(findings, lower, "battery", "battery (is )?(dead|swollen|needs replac\\w+)");
        fault(findings, lower, "pins", "bent pins?");

        Integer battery = null;
        Matcher b = BATTERY.matcher(t);
        if (b.find() && Integer.parseInt(b.group(1)) <= 100) {
            battery = Integer.parseInt(b.group(1));
        }

        List<String> signals = new ArrayList<>();
        signal(signals, lower, "PAYMENT_RISK",
                "gift ?cards?|western union|money ?gram|bitcoin|crypto(currency)? (only|payment)|wire transfer|deposit (to|before)|pay(ment)? (in )?advance|friends (and|&) family");
        signal(signals, lower, "REMOTE_ONLY", "shipping only|no (local )?pick ?up|no meet ?ups?|cannot meet");
        signal(signals, lower, "UNTESTED", "untested|as[- ]is|no returns|unable to test|can'?t test");
        if (!has(lower, "(never|not|no) (\\w+ ){0,2}min(ed|ing)")) {
            signal(signals, lower, "MINING_USE", "(used|used for|for) mining|mining (rig|card)|mined (on|with)");
        }
        return new ParsedListing(price, currency, inferred, grade, warranty, accessories, findings, battery, signals);
    }

    private static boolean has(String text, String regex) {
        return Pattern.compile("\\b(?:" + regex + ")\\b").matcher(text).find();
    }

    /** Records a fault unless the phrase is negated, e.g. "no artifacts" or "never crashes". */
    private static void fault(Map<String, Finding> out, String text, String key, String regex) {
        Matcher m = Pattern.compile("\\b(?:" + regex + ")\\b").matcher(text);
        while (m.find()) {
            String before = text.substring(Math.max(0, m.start() - 40), m.start());
            if (!Pattern.compile("\\b(no|not|never|without|zero|free of)\\b[^.;!\\n]*$").matcher(before).find()) {
                out.put(key, new Finding(CheckState.FAULT, Provenance.SELLER_REPORTED, null));
                return;
            }
        }
    }

    private static void signal(List<String> out, String text, String code, String regex) {
        if (has(text, regex)) {
            out.add(code);
        }
    }
}
