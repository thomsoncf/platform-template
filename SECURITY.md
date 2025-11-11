# Security Best Practices

This document outlines security best practices for deploying and maintaining this Workers for Platforms application.

## Secrets Management

### ⚠️ Never Commit Secrets to Version Control

**DO NOT** commit these values:
- API tokens (dispatch namespace, custom hostnames)
- Account IDs (already in placeholders)
- Database IDs (already in placeholders)
- Zone IDs
- Domain names (if sensitive)

### Storing Secrets

#### Production Secrets
Use Wrangler secrets for production:
```bash
# Dispatch namespace token (required)
echo "your-token" | wrangler secret put DISPATCH_NAMESPACE_API_TOKEN

# Custom hostnames token (optional)
echo "your-token" | wrangler secret put CLOUDFLARE_API_TOKEN
```

#### Local Development
Create `.dev.vars` file (already in `.gitignore`):
```bash
DISPATCH_NAMESPACE_API_TOKEN=your-dispatch-token
CLOUDFLARE_API_TOKEN=your-cloudflare-token
```

**Never commit `.dev.vars` to git!**

## Admin Endpoint Protection

The `/admin` endpoint exposes sensitive information:
- Database contents
- All deployed projects
- Infrastructure details

### Production Protection (Required)

Use [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-apps/) to protect `/admin`:

1. **Create Access Application**:
   - Application type: Self-hosted
   - Application domain: `yourdomain.com`
   - Path: `/admin*`

2. **Configure Access Policy**:
   - Policy name: Admin Access
   - Action: Allow
   - Include rule: Emails → Your authorized emails

3. **Test Access**:
   - Visit `/admin` - should redirect to authentication
   - After login, should access admin interface

## Input Validation

### User Inputs
Always validate:
- Subdomain format: `^[a-z0-9-]{1,63}$`
- Project names: Sanitize for XSS
- Script content: Consider sandboxing or content security policies

### Asset Uploads
Implement file validation:
```typescript
// File type restrictions
const allowedTypes = ['.html', '.css', '.js', '.jpg', '.png', '.svg', '.ico'];
const isValidType = asset.path.match(/\.(html|css|js|jpg|png|svg|ico)$/);

// File size limits
const maxFileSize = 10 * 1024 * 1024; // 10MB
const isValidSize = asset.size <= maxFileSize;

// Total upload size
const totalSize = assets.reduce((sum, a) => sum + a.size, 0);
const maxTotalSize = 50 * 1024 * 1024; // 50MB
```

## Rate Limiting

Consider adding rate limiting for:
- Project creation endpoint (`/projects`)
- Asset uploads
- Admin access attempts

Example using Cloudflare Rate Limiting:
```toml
# In wrangler.toml
[[unsafe.bindings]]
name = "RATE_LIMITER"
type = "ratelimit"
namespace_id = "your-namespace-id"

# Then in code:
const { success } = await env.RATE_LIMITER.limit({ key: clientIP });
if (!success) return c.text('Rate limit exceeded', 429);
```

## Database Security

### Access Control
- D1 database is bound only to this worker
- No direct external access
- All queries use parameterized statements (protection against SQL injection)

### Data Privacy
Consider what data is stored:
- Project scripts may contain sensitive logic
- Asset files may contain confidential information
- Limit who can access `/admin` to view this data

## Content Security Policy

For the builder interface, consider adding CSP headers:
```typescript
app.use('*', async (c, next) => {
  await next();
  c.header('Content-Security-Policy', 
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';"
  );
});
```

## Deployment Security

### Pre-deployment Checklist
- [ ] All secrets stored via `wrangler secret put` (not in wrangler.toml)
- [ ] `.dev.vars` in `.gitignore`
- [ ] Admin endpoint protected with Cloudflare Access
- [ ] Input validation enabled
- [ ] Rate limiting configured (if needed)
- [ ] CSP headers configured (if needed)
- [ ] File upload restrictions in place
- [ ] Account ID and Database ID are placeholders in committed code

### Post-deployment
- [ ] Test admin endpoint requires authentication
- [ ] Verify secrets are not exposed in logs
- [ ] Monitor for unusual activity via logs
- [ ] Set up alerting for errors or abuse patterns

## Monitoring

### Recommended Monitoring
```bash
# Real-time logs
npx wrangler tail

# Filter for errors
npx wrangler tail --format json | grep ERROR

# Monitor specific endpoints
npx wrangler tail | grep "/projects"
```

### Alerting
Consider setting up alerts for:
- High error rates
- Unusual deployment volumes
- Large asset uploads
- Failed authentication attempts (if using Access)

## Incident Response

If secrets are compromised:
1. Immediately rotate all API tokens
2. Update secrets: `wrangler secret put DISPATCH_NAMESPACE_API_TOKEN`
3. Review recent deployments for unauthorized access
4. Check D1 database for suspicious projects
5. Review admin access logs

## Compliance

Depending on your use case, consider:
- **GDPR**: If storing EU user data
- **Data retention**: Policy for how long to keep projects
- **User consent**: For tracking or analytics
- **Terms of Service**: For user-generated content

## Additional Resources

- [Cloudflare Workers Security](https://developers.cloudflare.com/workers/platform/security/)
- [Cloudflare Access Documentation](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/)
- [Workers for Platforms Security](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/security/)
- [D1 Database Security](https://developers.cloudflare.com/d1/platform/security/)
