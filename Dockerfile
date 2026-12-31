FROM node:20-bookworm-slim

# Install FFmpeg + Chromium shared libs required by @remotion/renderer
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    xdg-utils \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy root package files (needed so worker can bundle ../src/remotion/index.ts)
COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json ./server/

RUN npm install --no-audit --no-fund && npm --prefix server install --no-audit --no-fund

# Copy shared frontend Remotion composition + backend source
COPY tsconfig.json ./
COPY src ./src
COPY server/tsconfig.json ./server/tsconfig.json
COPY server/src ./server/src
COPY start-render.sh ./start-render.sh

RUN sed -i 's/\r$//' /app/start-render.sh \
  && chmod +x /app/start-render.sh \
  && npm --prefix server run build

ENV NODE_ENV=production
ENV PORT=10000
ENV REMOTION_ENTRY_PATH=../src/remotion/index.ts
ENV ENABLE_WORKER_IN_WEB=false

EXPOSE 10000

CMD ["/app/start-render.sh"]
