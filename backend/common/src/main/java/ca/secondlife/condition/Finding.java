package ca.secondlife.condition;

public record Finding(CheckState state, Provenance provenance, Double repairCostCad) {
    public static Finding unknown() {
        return new Finding(CheckState.UNKNOWN, Provenance.UNKNOWN, null);
    }
}
