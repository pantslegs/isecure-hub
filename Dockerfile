ARG NODE_IMAGE=node:24.22.3-bookworm-slim@sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54
FROM ${NODE_IMAGE} AS toolchain
WORKDIR /opt/hub
ENV PNPM_HOME=/opt/pnpm
ENV PATH="/opt/pnpm:${PATH}"
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
FROM toolchain AS development
RUN pnpm install --frozen-lockfile
COPY . .
CMD ["pnpm","dev"]
FROM development AS build
RUN pnpm build
FROM toolchain AS runtime-deps
RUN pnpm install --prod --frozen-lockfile
FROM ${NODE_IMAGE} AS production
ENV NODE_ENV=production PORT=3000
WORKDIR /opt/hub
COPY --from=runtime-deps /opt/hub/node_modules ./node_modules
COPY --from=build /opt/hub/dist ./dist
COPY package.json ./
COPY migrations ./migrations
COPY src ./src
RUN rm src/dev.ts src/seed.ts src/local-store.ts
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s CMD ["node","-e","fetch('http://127.0.0.1:3000/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","src/server.ts"]
