FROM node:22.24.0-alpine AS deps

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --omit=dev

FROM node:22.24.0-alpine

WORKDIR /usr/src/app

ENV NODE_ENV=production

COPY --from=deps /usr/src/app/node_modules ./node_modules
COPY . .

RUN mkdir -p uploads logs && chown -R node:node uploads logs
USER node

EXPOSE 3001
CMD ["node", "server.js"]
