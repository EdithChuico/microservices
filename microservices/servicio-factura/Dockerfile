FROM node:26-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=build_ca \
    if [ -s /run/secrets/build_ca ]; then \
        export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; \
    fi; \
    npm ci
COPY . .
RUN npm run build

FROM node:26-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=build_ca \
    if [ -s /run/secrets/build_ca ]; then \
        export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; \
    fi; \
    npm ci --omit=dev
COPY --from=builder /app/dist ./dist
EXPOSE 3003
CMD ["npm", "run", "start:prod"]
