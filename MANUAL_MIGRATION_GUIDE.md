# 🔧 Manual Database Migration Steps

Your CockroachDB cluster is experiencing connection throttling (common for new clusters in the first few minutes). Here's how to complete the setup:

---

## ✅ What's Already Done

- [x] CockroachDB cluster created and running
- [x] Database `clubhub` created
- [x] Local `.env` file created with credentials
- [x] Connection string configured

---

## 🔄 Wait 5-10 Minutes, Then Run Migration

CockroachDB serverless clusters sometimes throttle connections immediately after creation. This is normal.

### Option 1: Run Prisma Migration (Recommended)

**Wait 5-10 minutes**, then open a terminal and run:

```bash
cd "c:\c\pes\clubhub v2"
npx prisma db push
```

This will create all your database tables automatically.

### Option 2: Manual Schema Creation (If Prisma Still Fails)

If the migration still fails, you can create the schema manually using CockroachDB's SQL Shell:

1. **Go to CockroachDB Console**: https://cockroachlabs.cloud
2. **Open SQL Shell**: Click on your cluster → "SQL Shell"
3. **Switch to your database**:
   ```sql
   USE clubhub;
   ```

4. **Copy and run the complete schema** (I'll create this for you below)

---

## 📋 Complete SQL Schema (For Manual Creation)

If needed, run this in the CockroachDB SQL Shell:

```sql
-- Switch to clubhub database
USE clubhub;

-- Create ENUMS
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'BANNED');

-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username STRING UNIQUE NOT NULL,
  email STRING UNIQUE NOT NULL,
  password_hash STRING NOT NULL,
  display_name STRING,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  status "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  banned_at TIMESTAMPTZ,
  banned_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE INDEX idx_users_status ON users(status);

-- Email Verifications
CREATE TABLE email_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email STRING NOT NULL,
  otp_code STRING NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_verifications_email_expires ON email_verifications(email, expires_at);
CREATE INDEX idx_email_verifications_expires ON email_verifications(expires_at);

-- Owner Permissions
CREATE TABLE owner_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by UUID,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_owner_permissions_user ON owner_permissions(user_id);

-- Global Logs
CREATE TABLE global_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type STRING NOT NULL,
  performed_by UUID,
  tournament_id UUID NOT NULL,
  tournament_name STRING NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_global_logs_tournament ON global_logs(tournament_id);
CREATE INDEX idx_global_logs_created ON global_logs(created_at DESC);
CREATE INDEX idx_global_logs_action ON global_logs(action_type);

-- Tournaments
CREATE TABLE tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_name STRING NOT NULL,
  club_count INT NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_tournaments_created_by ON tournaments(created_by);
CREATE INDEX idx_tournaments_deleted ON tournaments(deleted_at);

-- Clubs
CREATE TABLE clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  club_name STRING NOT NULL,
  club_number INT NOT NULL,
  owner_user_id UUID,
  is_admin_club BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (tournament_id, club_number)
);

CREATE INDEX idx_clubs_tournament ON clubs(tournament_id);
CREATE INDEX idx_clubs_owner ON clubs(owner_user_id);

-- Admins
CREATE TABLE admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  user_id UUID NOT NULL,
  appointed_by UUID,
  appointed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (appointed_by) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (tournament_id, user_id)
);

CREATE INDEX idx_admins_tournament ON admins(tournament_id);
CREATE INDEX idx_admins_user ON admins(user_id);
CREATE INDEX idx_admins_tournament_user ON admins(tournament_id, user_id);

-- Balances
CREATE TABLE balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID UNIQUE NOT NULL,
  tournament_id UUID NOT NULL,
  amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
);

CREATE INDEX idx_balances_tournament ON balances(tournament_id);

-- Transactions
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  from_club_id UUID NOT NULL,
  to_club_id UUID NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  initiated_by UUID,
  transaction_type STRING NOT NULL,
  status STRING NOT NULL DEFAULT 'COMPLETED',
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (from_club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (to_club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (initiated_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_transactions_tournament_created ON transactions(tournament_id, created_at DESC);
CREATE INDEX idx_transactions_from_club ON transactions(from_club_id, created_at DESC);
CREATE INDEX idx_transactions_to_club ON transactions(to_club_id, created_at DESC);
CREATE INDEX idx_transactions_type ON transactions(transaction_type);

-- Daily Pay Limits
CREATE TABLE daily_pay_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID UNIQUE NOT NULL,
  tournament_id UUID NOT NULL,
  daily_limit DECIMAL(15,2) NOT NULL DEFAULT 10000.00,
  spent_today DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  last_reset_date DATE NOT NULL DEFAULT current_date(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
);

CREATE INDEX idx_daily_pay_limits_club ON daily_pay_limits(club_id);
CREATE INDEX idx_daily_pay_limits_reset ON daily_pay_limits(last_reset_date);

-- Player Cards
CREATE TABLE player_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  club_id UUID NOT NULL,
  player_name STRING NOT NULL,
  position STRING NOT NULL,
  rating INT NOT NULL,
  transfer_fee DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_player_cards_tournament ON player_cards(tournament_id);
CREATE INDEX idx_player_cards_club ON player_cards(club_id);
CREATE INDEX idx_player_cards_position ON player_cards(position);
CREATE INDEX idx_player_cards_rating ON player_cards(rating DESC);

-- Command Logs
CREATE TABLE command_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  command_text STRING NOT NULL,
  command_type STRING NOT NULL,
  executed_by UUID,
  target_entity_id UUID,
  target_entity_type STRING,
  status STRING NOT NULL,
  error_message STRING,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '10 days'),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (executed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_command_logs_tournament_created ON command_logs(tournament_id, created_at DESC);
CREATE INDEX idx_command_logs_executor ON command_logs(executed_by, created_at DESC);
CREATE INDEX idx_command_logs_expires ON command_logs(expires_at);
CREATE INDEX idx_command_logs_type ON command_logs(command_type);

-- Notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL,
  user_id UUID NOT NULL,
  club_id UUID,
  notification_type STRING NOT NULL,
  title STRING NOT NULL,
  message STRING NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE
);

CREATE INDEX idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_tournament ON notifications(tournament_id, created_at DESC);

-- Rate Limits
CREATE TABLE rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tournament_id UUID NOT NULL,
  last_action_at TIMESTAMPTZ NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  UNIQUE (user_id, tournament_id)
);

-- Tournament Settings
CREATE TABLE tournament_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID UNIQUE NOT NULL,
  daily_transfer_limit DECIMAL(15,2) NOT NULL DEFAULT 10000.00,
  initial_club_balance DECIMAL(15,2) NOT NULL DEFAULT 10000.00,
  max_squad_size INT NOT NULL DEFAULT 25,
  allow_player_trading BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
);

CREATE INDEX idx_tournament_settings_tournament ON tournament_settings(tournament_id);

-- Foreign key for self-referencing user banned_by
ALTER TABLE users ADD FOREIGN KEY (banned_by) REFERENCES users(id) ON DELETE SET NULL;

-- Foreign key for email verifications
ALTER TABLE email_verifications ADD FOREIGN KEY (email) REFERENCES users(email) ON DELETE CASCADE;
```

---

## ✅ Verify Schema Creation

After running the migration (either automatically or manually), verify it worked:

```bash
# Option 1: Use Prisma Studio
npx prisma studio

# Option 2: Check in CockroachDB Console
# Go to SQL Shell and run:
SHOW TABLES;
```

You should see all these tables:
- users
- email_verifications
- owner_permissions
- global_logs
- tournaments
- clubs
- admins
- balances
- transactions
- daily_pay_limits
- player_cards
- command_logs
- notifications
- rate_limits
- tournament_settings

---

## 🚀 Next Steps After Schema is Created

1. **Test locally**:
   ```bash
   npm run dev
   ```
   Visit http://localhost:3000

2. **Generate JWT secrets for production**:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   # Run again for REFRESH_SECRET
   ```

3. **Deploy to Netlify** (see [NETLIFY_DEPLOYMENT_GUIDE.md](./NETLIFY_DEPLOYMENT_GUIDE.md))

---

## 🐛 Troubleshooting

**Still getting connection errors?**
- Wait 10-15 minutes after cluster creation
- Check cluster status in CockroachDB console
- Verify the connection string is correct
- Try connecting via Prisma Studio: `npx prisma studio`

**Schema creation fails?**
- Copy the SQL above in smaller chunks (create a few tables at a time)
- Check SQL Shell for specific error messages
- Ensure you're on the `clubhub` database: `USE clubhub;`
