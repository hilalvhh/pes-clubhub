# ClubHub V2 - Netlify Deployment Guide

This guide will walk you through deploying ClubHub V2 to Netlify with CockroachDB.

---

## 📋 Prerequisites

- [x] GitHub account with your repository: `https://github.com/hilalvhh/pes-clubhub.git`
- [ ] Netlify account (free tier works)
- [ ] CockroachDB account (free tier available at https://cockroachlabs.cloud)

---

## 🗄️ Part 1: CockroachDB Setup

### Step 1: Create a CockroachDB Cluster

1. **Sign up/Login** to CockroachDB Cloud: https://cockroachlabs.cloud
2. Click **"Create Cluster"**
3. Choose **"Serverless"** (Free tier - perfect for development/production)
4. Select your **region** (choose closest to your users)
5. Name your cluster: `clubhub-v2-prod`
6. Click **"Create cluster"**

### Step 2: Create Database and Get Connection String

1. Once cluster is ready, click **"Connect"**
2. Select **"General connection string"**
3. **Create SQL User**:
   - Username: `clubhub_user` (or any name you prefer)
   - Click **"Generate & save password"**
   - **⚠️ IMPORTANT**: Copy and save the password immediately! You won't see it again.
4. You'll see a connection string like this:
   ```
   postgresql://clubhub_user:<PASSWORD>@<hostname>:26257/defaultdb?sslmode=verify-full
   ```
5. **Create the database**: 
   - Go to **"SQL Shell"** in the CockroachDB dashboard
   - Run this command:
     ```sql
     CREATE DATABASE clubhub;
     ```
6. **Update your connection string** to use your new database:
   ```
   postgresql://clubhub_user:<PASSWORD>@<hostname>:26257/clubhub?sslmode=verify-full
   ```
   
   Replace `<PASSWORD>` with the password you saved earlier.

### Step 3: Download CA Certificate (Optional but Recommended)

1. In the **"Connect"** dialog, download the **CA certificate**
2. Save it as `root.crt`
3. Update your connection string to include the cert path:
   ```
   postgresql://clubhub_user:<PASSWORD>@<hostname>:26257/clubhub?sslmode=verify-full&sslrootcert=/path/to/root.crt
   ```

> **Note**: For Netlify deployment, use `sslmode=verify-full` without the certificate file path.

---

## 🚀 Part 2: Netlify Deployment

### Step 1: Connect Your GitHub Repository

1. **Login to Netlify**: https://app.netlify.com
2. Click **"Add new site"** → **"Import an existing project"**
3. Select **"GitHub"** as your Git provider
4. Authorize Netlify to access your GitHub account
5. Search and select: **`hilalvhh/pes-clubhub`**

### Step 2: Configure Build Settings

On the deployment configuration page, enter these settings:

- **Branch to deploy**: `master`
- **Build command**: 
  ```
  npm run build
  ```
- **Publish directory**: 
  ```
  .next
  ```
- **Base directory**: (leave empty)

### Step 3: Set Environment Variables

Click **"Show advanced"** → **"New variable"** and add these:

#### Required Variables:

| Variable Name | Value | Example |
|--------------|-------|---------|
| `DATABASE_URL` | Your CockroachDB connection string | `postgresql://user:pass@host:26257/clubhub?sslmode=verify-full` |
| `JWT_SECRET` | Random 64-character string | Generate using: `openssl rand -hex 32` |
| `REFRESH_SECRET` | Random 64-character string (different from JWT_SECRET) | Generate using: `openssl rand -hex 32` |
| `NODE_ENV` | `production` | `production` |

#### Optional Email Variables (if using email features):

| Variable Name | Value | Notes |
|--------------|-------|-------|
| `SMTP_HOST` | Your SMTP host | e.g., `smtp.gmail.com` |
| `SMTP_PORT` | Your SMTP port | e.g., `587` |
| `SMTP_USER` | Your email address | e.g., `your-email@gmail.com` |
| `SMTP_PASS` | Your email password/app password | For Gmail, use App Password |
| `EMAIL_FROM` | Sender email | e.g., `ClubHub <noreply@clubhub.com>` |

### Step 4: Generate Secure Secrets

**On your local machine**, run these commands to generate secure secrets:

```bash
# For JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# For REFRESH_SECRET (run again for a different value)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Or use the provided helper:

```bash
node get_hash.js
```

Copy these values and paste them into Netlify environment variables.

### Step 5: Deploy!

1. Click **"Deploy site"**
2. Netlify will:
   - Clone your repository
   - Install dependencies (`npm install`)
   - Generate Prisma Client (`prisma generate` via postinstall)
   - Build your Next.js app (`next build`)
   - Deploy to their CDN

3. Wait for deployment to complete (usually 2-5 minutes)

---

## 🔧 Part 3: Post-Deployment Setup

### Step 1: Run Database Migrations

After your first deployment, you need to push your Prisma schema to CockroachDB:

1. **On your local machine**, create a `.env.production` file:
   ```env
   DATABASE_URL="postgresql://clubhub_user:<PASSWORD>@<hostname>:26257/clubhub?sslmode=verify-full"
   ```

2. **Push the schema to CockroachDB**:
   ```bash
   npx prisma db push --schema=./prisma/schema.prisma
   ```

   This will:
   - Create all tables
   - Set up indexes
   - Configure relationships

3. **Verify the migration**:
   ```bash
   npx prisma studio
   ```
   This opens a GUI to view your database tables.

### Step 2: Test Your Deployment

1. Visit your Netlify site URL (e.g., `https://your-site-name.netlify.app`)
2. Try to:
   - Register a new account
   - Verify email (if email is configured)
   - Login
   - Create a tournament
3. Monitor Netlify Functions logs for any errors

### Step 3: Configure Custom Domain (Optional)

1. In Netlify dashboard, go to **"Domain settings"**
2. Click **"Add custom domain"**
3. Follow DNS configuration instructions
4. Enable **"Force HTTPS"**

---

## 🔐 Security Checklist

Before going to production, ensure:

- [x] `JWT_SECRET` and `REFRESH_SECRET` are **strong and unique**
- [x] `NODE_ENV` is set to `production`
- [x] Database connection uses `sslmode=verify-full`
- [x] `.env` file is in `.gitignore` (already configured)
- [x] HTTPS is enforced on Netlify
- [ ] Set up monitoring/alerts in CockroachDB console
- [ ] Review and adjust rate limiting if needed

---

## 🐛 Troubleshooting

### Build Fails on Netlify

**Issue**: Build fails with Prisma errors

**Solution**: 
1. Check that `DATABASE_URL` is set in Netlify environment variables
2. Verify the connection string is correct
3. Make sure `prisma generate` runs in `postinstall` script

### API Routes Return 500 Errors

**Issue**: Database connection fails

**Solution**:
1. Check CockroachDB cluster is running
2. Verify `DATABASE_URL` in Netlify environment variables
3. Ensure database migrations were run: `npx prisma db push`
4. Check Netlify Functions logs for specific error messages

### "Prisma Client not generated" Error

**Solution**:
Add this to your `package.json` scripts (already configured):
```json
"postinstall": "prisma generate"
```

Redeploy on Netlify.

### Connection Timeout to CockroachDB

**Solution**:
1. Check your connection string includes `?sslmode=verify-full`
2. Verify the hostname and port are correct
3. Ensure your CockroachDB cluster is in an active state
4. Try connecting locally with `npx prisma studio` to verify credentials

---

## 📊 Monitoring

### CockroachDB Console
- Monitor database performance: https://cockroachlabs.cloud
- Check query performance
- Set up alerts for high usage

### Netlify Dashboard
- View deployment logs
- Monitor function invocations
- Check Analytics tab for traffic

---

## 🔄 Future Deployments

After initial setup, deployments are automatic:

1. Push code to `master` branch on GitHub:
   ```bash
   git add .
   git commit -m "Your update message"
   git push github master
   ```

2. Netlify automatically:
   - Detects the push
   - Builds the new version
   - Deploys if build succeeds
   - Rolls back if build fails

3. No need to re-run Prisma migrations unless you change the schema

---

## 💡 Tips

1. **Use Netlify CLI** for local testing:
   ```bash
   npm install -g netlify-cli
   netlify dev
   ```

2. **Preview Deployments**: Every PR to your GitHub repo creates a preview deployment

3. **Environment Variables**: Use Netlify UI to manage secrets - never commit them to Git

4. **Database Backups**: CockroachDB automatically backs up your data - configure retention in their console

5. **Prisma Studio**: Use `npx prisma studio` locally to manage data visually

---

## 📞 Support

- **Netlify Docs**: https://docs.netlify.com
- **CockroachDB Docs**: https://www.cockroachlabs.com/docs
- **Prisma Docs**: https://www.prisma.io/docs
- **Next.js Docs**: https://nextjs.org/docs

---

## ✅ Deployment Checklist

Use this checklist to ensure everything is configured:

### CockroachDB Setup
- [ ] Created CockroachDB serverless cluster
- [ ] Created database user with password
- [ ] Created `clubhub` database
- [ ] Saved connection string securely
- [ ] Ran `prisma db push` to create tables

### Netlify Setup
- [ ] Connected GitHub repository
- [ ] Configured build settings (build command, publish directory)
- [ ] Added `DATABASE_URL` environment variable
- [ ] Added `JWT_SECRET` environment variable (generated securely)
- [ ] Added `REFRESH_SECRET` environment variable (generated securely)
- [ ] Added `NODE_ENV=production` environment variable
- [ ] Added email environment variables (if using email features)
- [ ] Triggered first deployment
- [ ] Verified site is accessible

### Testing
- [ ] Can register new user
- [ ] Can login
- [ ] Can create tournament
- [ ] Database queries work
- [ ] No console errors in browser
- [ ] Netlify Functions logs show no errors

### Production Readiness
- [ ] Custom domain configured (optional)
- [ ] HTTPS enforced
- [ ] Monitoring set up
- [ ] Secrets are strong and unique
- [ ] `.env` not committed to Git

---

**Congratulations! Your ClubHub V2 is now live on Netlify! 🎉**
