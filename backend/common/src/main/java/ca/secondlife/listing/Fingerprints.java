package ca.secondlife.listing;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** Stable hashes used for duplicate detection. */
public final class Fingerprints {
    private Fingerprints() {
    }

    public static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest, 0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Ignores case, punctuation and whitespace so trivially edited reposts still match. */
    public static String description(String text) {
        return sha256(text == null ? "" : text.toLowerCase().replaceAll("[^a-z0-9]+", ""));
    }
}
