FROM golang:1.25-alpine AS builder
WORKDIR /src
COPY systems/go-redis/go.mod systems/go-redis/go.sum ./
RUN --mount=type=secret,id=ca if test -f /run/secrets/ca; then export SSL_CERT_FILE=/run/secrets/ca; fi; go mod download
COPY systems/go-redis/main.go .
COPY systems/go-redis/redis/ redis/
RUN CGO_ENABLED=0 go build -o /server .

FROM scratch AS redis
COPY --from=builder /server /server
USER 10001
WORKDIR /data
ENTRYPOINT ["/server"]

FROM oven/bun:1.3.13-debian AS api
WORKDIR /app
COPY hosting-lab/package.json hosting-lab/bun.lock ./
RUN --mount=type=secret,id=ca if test -f /run/secrets/ca; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; bun install --frozen-lockfile
COPY --chown=bun:bun hosting-lab/server.ts .
RUN chmod 644 package.json bun.lock
ENV NODE_ENV=production
USER bun
CMD ["bun", "server.ts"]

FROM nginx:stable-alpine AS edge
COPY --chown=nginx:nginx hosting-lab/nginx.conf /etc/nginx/nginx.conf
COPY --chown=nginx:nginx hosting-lab/public/ /site/
COPY --chown=nginx:nginx hosting-lab/nginx.conf hosting-lab/server.ts hosting-lab/Dockerfile hosting-lab/compose.yaml /site/source/
COPY --chown=nginx:nginx systems/go-redis/redis/connection.go .github/workflows/hosting-lab.yml /site/source/
USER nginx
ENTRYPOINT ["nginx", "-g", "daemon off;"]
