# 🚀 Quick Deployment Reference

## Generate Secure Secrets (Run Locally)

```bash
# Generate JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate REFRESH_SECRET (run again)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Essential Netlify Environment Variables

```
DATABASE_URL=postgresql://user:pass@host:26257/clubhub?sslmode=verify-full
JWT_SECRET=<generated-secret-1>
REFRESH_SECRET=<generated-secret-2>
NODE_ENV=production
```

## CockroachDB Quick Setup

1. **Create Cluster**: https://cockroachlabs.cloud → "Create Cluster" → Serverless
2. **Create Database**:
   ```sql
   CREATE DATABASE clubhub;
   ```
3. **Get Connection String**: Click "Connect" → Copy connection string
4. **Update DATABASE_URL**: Replace `defaultdb` with `clubhub` in the connection string

## Netlify Build Settings

- **Build command**: `npm run build`
- **Publish directory**: `.next`
- **Branch**: `master`

## First Deployment - Run Migrations

After Netlify deployment completes:

```bash
# On your local machine
npx prisma db push
```

## Verify Deployment

1. Visit your Netlify URL
2. Register a new account
3. Create a tournament
4. Check Netlify Functions logs for errors

---

**Full Guide**: See [NETLIFY_DEPLOYMENT_GUIDE.md](./NETLIFY_DEPLOYMENT_GUIDE.md)
