# The public playground: guard, seller and the static site in one container. Keys come from the environment, never the image.
FROM node:22-bookworm
WORKDIR /app
ENV CI=true
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @livery/demo...
ENV NODE_ENV=production
CMD ["bash", "demo/start-playground.sh"]
