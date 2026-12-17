package ca.secondlife.api;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import software.amazon.awssdk.core.exception.SdkException;

@RestControllerAdvice
class Errors {
    private static final Logger LOG = LoggerFactory.getLogger(Errors.class);

    static class NotFound extends RuntimeException {
        NotFound(String what) {
            super(what + " not found");
        }
    }

    private static ProblemDetail of(HttpStatus status, String detail) {
        return ProblemDetail.forStatusAndDetail(status, detail);
    }

    @ExceptionHandler(NotFound.class)
    ProblemDetail notFound(NotFound e) {
        return of(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ProblemDetail badRequest(IllegalArgumentException e) {
        return of(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ProblemDetail unreadable(HttpMessageNotReadableException e) {
        return of(HttpStatus.BAD_REQUEST, "request body is not valid for this endpoint");
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException e) {
        ProblemDetail detail = of(HttpStatus.BAD_REQUEST, "validation failed");
        List<String> fields = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + " " + f.getDefaultMessage()).sorted().toList();
        detail.setProperty("errors", fields);
        return detail;
    }

    @ExceptionHandler(ca.secondlife.app.AnalyticsClient.Unavailable.class)
    ProblemDetail analytics(RuntimeException e) {
        return of(HttpStatus.SERVICE_UNAVAILABLE, e.getMessage());
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ProblemDetail tooLarge(Exception e) {
        return of(HttpStatus.CONTENT_TOO_LARGE, "file is too large");
    }

    @ExceptionHandler(SdkException.class)
    ProblemDetail dependency(SdkException e) {
        LOG.error("storage or queue unavailable", e);
        return of(HttpStatus.SERVICE_UNAVAILABLE, "a local dependency is unavailable; please retry");
    }
}
