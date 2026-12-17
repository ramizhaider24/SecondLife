# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY common/pom.xml common/
COPY api/pom.xml api/
COPY worker/pom.xml worker/
COPY common/src common/src
COPY api/src api/src
COPY worker/src worker/src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests

FROM eclipse-temurin:21-jre AS runtime
# Apply published security fixes; pebble (an unused service manager in the base image) is removed.
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/* /usr/bin/pebble \
    && useradd --system --uid 10001 app
WORKDIR /app
# Inert unless JAVA_TOOL_OPTIONS enables it (observability profile).
ADD --checksum=sha256:da44154cea128257779c8a782b9651fd7c0c6aa177cd3810f9a867ac8509555d --chmod=755 \
    https://repo1.maven.org/maven2/io/opentelemetry/javaagent/opentelemetry-javaagent/2.34.0/opentelemetry-javaagent-2.34.0.jar /otel/agent.jar
USER app

FROM runtime AS api
COPY --from=build /src/api/target/api.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]

FROM runtime AS worker
COPY --from=build /src/worker/target/worker.jar app.jar
EXPOSE 8081
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
