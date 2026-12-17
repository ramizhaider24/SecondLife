package ca.secondlife.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ca.secondlife.Json;
import org.junit.jupiter.api.Test;

class ImagesTest {
    @Test
    void typeComesFromTheBytesNotTheName() {
        assertThat(Images.sniff(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0})).isEqualTo("image/jpeg");
        assertThat(Images.sniff(new byte[] {(byte) 0x89, 'P', 'N', 'G', 0, 0, 0, 0, 0})).isEqualTo("image/png");
        assertThat(Images.sniff("RIFF0000WEBPxx".getBytes())).isEqualTo("image/webp");
        assertThatThrownBy(() -> Images.sniff("<svg onload=alert(1)>".getBytes()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Images.sniff(new byte[0])).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void eitherAHashMatchOrAnEmbeddingMatchMarksADuplicate() {
        assertThat(Images.isDuplicate(10, 0)).isTrue();
        assertThat(Images.isDuplicate(11, 0.93)).isTrue();
        assertThat(Images.isDuplicate(11, 0.92)).isFalse();
    }

    @Test
    void cosineOfMissingOrMismatchedVectorsIsZero() {
        var unit = Json.MAPPER.readTree("[0.6,0.8]");
        assertThat(Images.cosine(unit, unit)).isEqualTo(1.0, org.assertj.core.api.Assertions.within(1e-9));
        assertThat(Images.cosine(unit, null)).isZero();
        assertThat(Images.cosine(unit, Json.MAPPER.readTree("[1]"))).isZero();
    }
}
