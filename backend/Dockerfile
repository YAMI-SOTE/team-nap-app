# Three stages — see docs/deployment/docker-images.md.
#
#   build    full toolchain (TypeScript, Prisma CLI, tsx); compiles dist/
#   migrate  = build + `prisma migrate deploy`; run once per deploy by the
#            `migrate` compose service (also used for `npm run db:seed`)
#   (final)  the API server: production dependencies only, ~460MB less

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY package*.json ./
# `--omit=optional` too: @prisma/client lists `prisma` and `typescript` as
# optional peers, so npm marks the whole Prisma CLI tree "devOptional" and
# `--omit=dev` alone keeps it. The cache clean must be in the same RUN.
RUN npm ci --omit=dev --omit=optional && npm cache clean --force

# The generated Prisma client (from `prisma generate` in the build stage).
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY scripts ./scripts

USER node
EXPOSE 3000
# Migrations are applied by the `migrate` service before this starts.
CMD ["node", "--import", "./dist/instrument.js", "dist/server.js"]
