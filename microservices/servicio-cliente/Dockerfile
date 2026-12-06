FROM oven/bun:1
WORKDIR /app
COPY package.json bun.lock ./
RUN --mount=type=secret,id=build_ca \
    if [ -s /run/secrets/build_ca ]; then \
        export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; \
    fi; \
    bun install --frozen-lockfile
COPY . .
EXPOSE 3001
CMD ["bun", "run", "index.ts"]
