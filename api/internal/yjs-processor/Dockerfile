FROM node:24-alpine
RUN apk --no-cache upgrade

WORKDIR /app

# Copy package files
COPY package.json ./

# Install dependencies
# The service does not need npm, and its own packages have open vulnerabilities.
RUN npm install --production && rm -rf /usr/local/lib/node_modules/npm /root/.npm

# Copy application code
COPY index.js ./

USER node

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1); });"

# Run the service
CMD ["node", "index.js"]
