FROM node:24-alpine AS build
WORKDIR /app
COPY package.json server.ts .env.example ./
COPY lib lib
COPY public public
COPY scripts/build.mjs scripts/build.mjs
RUN npm run build
FROM node:24-alpine
WORKDIR /app
COPY --from=build --chown=node:node /app/dist .
ENV HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node","server.ts"]
