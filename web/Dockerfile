# Build stage — React SPA, runs on host arch for speed
FROM --platform=$BUILDPLATFORM node:24-alpine AS builder

# Build arguments for version info
ARG VERSION=dev
ARG GIT_COMMIT=unknown
ARG BUILD_TIME=unknown

WORKDIR /build

# Copy API spec for type generation
COPY api/openapi.yaml /api/openapi.yaml

# Copy package files
COPY web/package*.json ./

# Install dependencies (BUILDPLATFORM finds correct native binaries automatically)
RUN --mount=type=cache,target=/root/.npm \
    npm ci --production=false

# Copy web source code
COPY web/ .

# Remove .env to use production config (empty API URL for nginx proxy)
RUN rm -f .env

# Generate types and build production bundle with version info
ENV VITE_VERSION=$VERSION
ENV VITE_GIT_COMMIT=$GIT_COMMIT
ENV VITE_BUILD_TIME=$BUILD_TIME
RUN npm run build

# Build stage — Docusaurus docs, runs on host arch for speed
FROM --platform=$BUILDPLATFORM node:24-alpine AS docs-builder

WORKDIR /docs-build

# Copy package files first for caching
COPY docs-site/package*.json ./

# Install dependencies
RUN --mount=type=cache,target=/root/.npm \
    npm ci --production=false

# Copy docs source
COPY docs-site/ .

# Build static site
RUN npm run build

# Production stage
FROM nginx:1.31-alpine

# Install curl for health checks
RUN apk --no-cache upgrade && apk add --no-cache curl

# Create non-root user
RUN addgroup -g 1001 -S taskai && \
    adduser -u 1001 -S taskai -G taskai

# Copy custom nginx config
COPY <<EOF /etc/nginx/nginx.conf
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log warn;
pid /var/run/nginx.pid;

events {
    worker_connections 1024;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    log_format main '\$remote_addr - \$remote_user [\$time_local] "\$request" '
                    '\$status \$body_bytes_sent "\$http_referer" '
                    '"\$http_user_agent" "\$http_x_forwarded_for"';

    access_log /var/log/nginx/access.log main;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/json
        application/javascript
        application/xml+rss
        application/rss+xml
        font/truetype
        font/opentype
        application/vnd.ms-fontobject
        image/svg+xml;

    server {
        listen 80;
        server_name _;
        root /usr/share/nginx/html;
        index index.html;

        # Security headers
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-XSS-Protection "1; mode=block" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;

        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }

        # Proxy API requests to backend (^~ prevents regex override)
        location ^~ /api/ {
            proxy_pass http://api:8080/api/;
            proxy_http_version 1.1;
            # Sync objects are up to 8 MiB; the API limits every other body to 1 MiB itself
            client_max_body_size 9m;
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
            proxy_connect_timeout 30s;
            proxy_send_timeout 30s;
            proxy_read_timeout 30s;
        }

        # go-draw canvas editor (^~ prevents static asset regex from catching .js files)
        location ^~ /draw/ {
            proxy_pass http://api:8080/draw/;
            proxy_http_version 1.1;
            proxy_set_header Host \$host;
            proxy_set_header X-Real-IP \$remote_addr;
            proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto \$scheme;
        }

        # Redirect /docs to /docs/
        location = /docs {
            return 301 /docs/;
        }

        # Docusaurus documentation site
        location ^~ /docs/ {
            alias /usr/share/nginx/html/docs/;
            try_files \$uri \$uri/ /docs/index.html;
        }

        # SPA routing - serve index.html for all routes
        location / {
            try_files \$uri \$uri/ /index.html;
        }

        # Health check endpoint
        location /health {
            access_log off;
            return 200 "healthy\n";
            add_header Content-Type text/plain;
        }
    }
}
EOF

# Copy built assets from builder
COPY --from=builder --chown=nginx:nginx /build/dist /usr/share/nginx/html

# Copy Docusaurus docs
COPY --from=docs-builder --chown=nginx:nginx /docs-build/build /usr/share/nginx/html/docs

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/health || exit 1

# Run nginx in foreground
CMD ["nginx", "-g", "daemon off;"]
