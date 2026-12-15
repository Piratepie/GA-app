FROM node:24-slim

WORKDIR /app

COPY server.mjs users.json ./

EXPOSE 8080

USER node

CMD ["node", "server.mjs"]
