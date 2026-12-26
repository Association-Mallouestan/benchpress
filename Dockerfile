FROM node:22-bookworm-slim

WORKDIR /app
ENV HOME=/tmp

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY eleventy.config.js ./
COPY src ./src

CMD ["npm", "run", "build"]

