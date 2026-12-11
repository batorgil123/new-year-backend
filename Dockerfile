# Lightsail Container Service-д зориулсан production image.
# Build: docker build --platform linux/amd64 -t new-year-backend:latest .

FROM node:22-alpine AS base
# package.json-ийн packageManager (pnpm@10.15.1)-ийг corepack татаж ашиглана
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml .npmrc ./

# 1) Build: nest CLI, typescript (devDependencies) хэрэгтэй
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

# 2) Зөвхөн production dependency — image-ийг жижиг байлгана
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod

# 3) Runtime: pnpm, source code, devDependencies байхгүй
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PORT=4000
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
# root биш хэрэглэгчээр ажиллуулна
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
