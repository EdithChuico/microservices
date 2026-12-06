FROM node:26-alpine AS swagger
RUN --mount=type=secret,id=build_ca \
    if [ -s /run/secrets/build_ca ]; then \
        export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; \
    fi; \
    npm install --prefix /swagger --ignore-scripts --no-audit --no-fund swagger-ui-dist@5.36.0

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN --mount=type=secret,id=build_ca \
    if [ -s /run/secrets/build_ca ]; then \
        cat /etc/ssl/certs/ca-certificates.crt /run/secrets/build_ca > /tmp/build-ca.pem && \
        pip install --cert /tmp/build-ca.pem --no-cache-dir -r requirements.txt && \
        rm /tmp/build-ca.pem; \
    else \
        pip install --no-cache-dir -r requirements.txt; \
    fi
COPY . .
COPY --from=swagger /swagger/node_modules/swagger-ui-dist/swagger-ui-bundle.js \
    /swagger/node_modules/swagger-ui-dist/swagger-ui.css /opt/swagger-ui/
EXPOSE 3002
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3002"]
