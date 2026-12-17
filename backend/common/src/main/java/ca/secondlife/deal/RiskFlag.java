package ca.secondlife.deal;

public record RiskFlag(String code, Severity severity, String title, String explanation) {
    public enum Severity { LOW, MEDIUM, HIGH }
}
