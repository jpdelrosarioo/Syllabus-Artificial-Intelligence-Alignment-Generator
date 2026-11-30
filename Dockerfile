# Production container for Syllabus Management System API (Railway / Docker).
# Uses Debian glibc (bookworm-slim) so native modules (@napi-rs/canvas, sharp, tesseract.js) work reliably.
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates fontconfig fonts-liberation \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Root package.json declares "type": "module" for src/lib/pdfImport*.js imported dynamically by the PDF worker.
COPY package.json ./package.json

# Install backend production dependencies only
COPY server/package.json server/package-lock.json ./server/
WORKDIR /app/server
RUN npm ci --omit=dev

# Copy shipping backend runtime files (and shared/src helpers imported by server/)
WORKDIR /app
COPY server ./server
COPY shared ./shared
COPY src/lib/pdfImport.js ./src/lib/pdfImport.js
COPY src/lib/pdfImportReview.js ./src/lib/pdfImportReview.js
COPY src/data/officialProgramOutcomes.json ./src/data/officialProgramOutcomes.json
COPY scripts/credential-readiness.cjs ./scripts/credential-readiness.cjs

# Persistent volume mount point (attach Railway Volume at /data and set UPLOAD_DIR=/data/uploads, PRIVATE_DIR=/data/private)
RUN mkdir -p /data/uploads /data/private

WORKDIR /app/server
ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "index.js"]
