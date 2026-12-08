FROM oven/bun:1.4.2 AS build
WORKDIR /app
COPY package.json bun.lock* ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
RUN bun install --filter @app/web
COPY apps/web apps/web
RUN bun run --cwd apps/web build

FROM oven/bun:1.4.2-slim
WORKDIR /app
COPY --from=build --chown=bun:bun /app/apps/web/build ./build
COPY --from=build --chown=bun:bun /app/apps/web/package.json ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
USER bun
EXPOSE 8080
CMD ["bun", "build/index.js"]
