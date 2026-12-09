FROM node:24-slim

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY database ./database
COPY src ./src
COPY assets ./assets
COPY uploads ./uploads

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

EXPOSE 3000

CMD ["node", "--no-warnings", "server.js"]
