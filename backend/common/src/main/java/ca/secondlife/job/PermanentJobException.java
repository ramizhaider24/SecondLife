package ca.secondlife.job;

/** A failure that retrying cannot fix, such as invalid input. */
public class PermanentJobException extends RuntimeException {
    public PermanentJobException(String message) {
        super(message);
    }
}
