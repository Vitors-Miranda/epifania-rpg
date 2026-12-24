# Build da Mesa ao Vivo (Express + Prisma). Contexto: raiz do repositório.
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json ./server/
RUN npm --prefix server ci

COPY server ./server
RUN cd server && npx prisma generate && npm run build

FROM node:20-alpine AS runtime
WORKDIR /app/server
ENV NODE_ENV=production
COPY --from=build /app /app
EXPOSE 3001
CMD ["npm", "run", "start"]
