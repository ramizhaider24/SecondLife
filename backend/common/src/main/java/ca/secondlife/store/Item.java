package ca.secondlife.store;

import java.time.Instant;

/** One stored record: key, optional index key, JSON body and a version for optimistic locking. */
public record Item(String pk, String sk, String gsi1pk, String gsi1sk, String data, long version, Instant expiresAt) {

    public static Item of(String pk, String sk, String data) {
        return new Item(pk, sk, null, null, data, 1, null);
    }

    public Item indexed(String indexPk, String indexSk) {
        return new Item(pk, sk, indexPk, indexSk, data, version, expiresAt);
    }

    public Item expiring(Instant at) {
        return new Item(pk, sk, gsi1pk, gsi1sk, data, version, at);
    }

    public Item next(String newData) {
        return new Item(pk, sk, gsi1pk, gsi1sk, newData, version + 1, expiresAt);
    }
}
