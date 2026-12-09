# Image for the Task API
FROM node:22-slim

WORKDIR /app

# Install dependencies first so Docker can cache this layer between code changes
COPY package.json package-lock.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

ENV PORT=8000
EXPOSE 8000
CMD ["node", "server.js"]
