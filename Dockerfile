FROM node:22-bookworm-slim

WORKDIR /app
ENV HOME=/tmp

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && rm -rf /tmp/.npm

COPY eleventy.config.js ./
COPY src ./src

CMD ["npm", "run", "build"]

