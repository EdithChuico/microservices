FROM maven:3.9-eclipse-temurin-17-alpine AS build
WORKDIR /app
COPY pom.xml ./
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 --mount=type=secret,id=build_ca \
    set -eu; \
    if [ -s /run/secrets/build_ca ]; then \
        cp "$JAVA_HOME/lib/security/cacerts" /tmp/maven-cacerts; \
        keytool -importcert -noprompt -alias local-build-ca -file /run/secrets/build_ca \
            -keystore /tmp/maven-cacerts -storepass changeit; \
        export MAVEN_OPTS="${MAVEN_OPTS:-} -Djavax.net.ssl.trustStore=/tmp/maven-cacerts"; \
    fi; \
    mvn -B -DskipTests package; \
    rm -f /tmp/maven-cacerts

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/api-gateway-*.jar app.jar
EXPOSE 3000
ENTRYPOINT ["java", "-jar", "app.jar"]
