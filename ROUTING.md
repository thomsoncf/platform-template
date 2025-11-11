# Routing Configuration

## Domain Structure

This application uses a custom domain structure for hosting the builder and deployed applications:

### Builder Interface
- **Domain**: `build.yourdomain.com` (configurable via `BUILDER_DOMAIN`)
- **Purpose**: Main interface for creating and managing websites
- **Route**: `{ pattern = "build.yourdomain.com", zone_name = "yourdomain.com", custom_domain = true }`

### Deployed Apps
- **Domain**: `*.yourdomain.com` (configurable via `APPS_DOMAIN`)
- **Purpose**: Deployed user websites/apps
- **Route**: `{ pattern = "*.yourdomain.com/*", zone_name = "yourdomain.com" }`
- **Example**: `myproject.yourdomain.com`

## How It Works

1. **Builder Access**: Users visit `build.yourdomain.com` (or `your-worker.workers.dev`) to create websites
2. **App Deployment**: When users deploy, their app is created at `{subdomain}.yourdomain.com`
3. **Request Routing**:
   - Requests to `build.yourdomain.com` → Builder interface
   - Requests to `*.yourdomain.com` (with subdomain) → Dispatch namespace worker lookup
   - Worker fetches project from D1 database
   - Worker dispatches request to the appropriate user script in isolation

## Configuration Files

### wrangler.toml
```toml
# Uncomment and configure for your domain:
routes = [
  { pattern = "build.yourdomain.com", zone_name = "yourdomain.com", custom_domain = true },
  { pattern = "*.yourdomain.com/*", zone_name = "yourdomain.com" }
]

[vars]
BUILDER_DOMAIN = "build.yourdomain.com"  # Builder interface domain
APPS_DOMAIN = "yourdomain.com"           # Base domain for deployed apps
```

### DNS Requirements

For this setup to work, configure the following DNS records in Cloudflare:

1. **Builder domain**:
   - Type: CNAME or A/AAAA
   - Name: `build` (for build.yourdomain.com)
   - Target: Your Worker (typically a Cloudflare IP)

2. **Wildcard for apps**:
   - Type: CNAME or A/AAAA
   - Name: `*` (for *.yourdomain.com)
   - Target: Your Worker (typically a Cloudflare IP)

### Workers.dev Fallback

If you don't configure custom domains, the application falls back to workers.dev routing:
- **Builder**: `https://your-worker.workers.dev`
- **Apps**: `https://your-worker.workers.dev/projectname`

## Asset Upload API

The platform now supports static asset uploads using Cloudflare's Asset Upload API:

1. **Manifest Creation**: Generate SHA-256 hashes for each file
2. **Upload Session**: Create session with file manifest
3. **File Upload**: Upload base64-encoded files to Cloudflare
4. **Deployment**: Deploy worker with asset completion token
5. **Access**: Assets available via `env.ASSETS` binding in worker code

### Usage in Worker Code
```javascript
export default {
  async fetch(request, env) {
    // This Worker serves static assets uploaded to your binding (env.ASSETS)
    // Cloudflare will automatically return the correct file or a 404 if not found
    return env.ASSETS.fetch(request);
  },
};
```
