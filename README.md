# ClubHub - eFootball Tournament Management Platform

Backend-only system for managing eFootball tournaments with role-based permissions, tournament isolation, and secure money transactions.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Database**: CockroachDB (PostgreSQL-compatible)
- **ORM**: Prisma
- **Authentication**: JWT + Argon2
- **Language**: TypeScript

## Project Structure

```
clubhub/
├── prisma/
│   └── schema.prisma          # Database schema (14 models)
├── src/
│   ├── app/
│   │   └── api/
│   │       └── auth/          # Authentication endpoints
│   ├── lib/
│   │   ├── auth.ts            # Auth utilities (JWT, Argon2, OTP)
│   │   └── prisma.ts          # Prisma client singleton
│   └── middleware/
│       └── auth.ts            # Auth middleware & permissions
├── package.json
├── tsconfig.json
└── .env.example
```

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and update:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` - CockroachDB connection string
- `JWT_SECRET` - Secret for access tokens
- `REFRESH_SECRET` - Secret for refresh tokens

### 3. Generate Prisma Client

```bash
npm run db:generate
```

### 4. Push Database Schema

```bash
npm run db:push
```

Or use migrations for production:

```bash
npm run db:migrate
```

### 5. Run Development Server

```bash
npm run dev
```

Server runs at `http://localhost:3000`

## API Endpoints (Implemented)

### Authentication

- `POST /api/auth/register` - Create user account + send OTP
- `POST /api/auth/verify-otp` - Verify email with OTP
- `POST /api/auth/login` - Login (returns JWT + refresh token)
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout (clear refresh token)

## Database Schema

14 tables with complete relations:

**Global Scope:**
- `users` - User accounts
- `email_verifications` - OTP verification
- `owner_permissions` - Global owner role
- `global_logs` - Permanent audit logs

**Tournament Scope:**
- `tournaments` - Tournament metadata
- `clubs` - Teams within tournaments
- `admins` - Tournament admins
- `balances` - Club money (optimistic locking)
- `transactions` - Immutable transaction history
- `daily_pay_limits` - Daily spending limits
- `player_cards` - Tournament players
- `command_logs` - Command execution logs (10-day expiry)
- `notifications` - In-app notifications
- `rate_limits` - Action rate limiting (1/5s)

## Security Features

✅ Argon2 password hashing  
✅ JWT with 15-minute expiry  
✅ Refresh token rotation  
✅ Email OTP verification  
✅ Rate limiting (1 action per 5 seconds)  
✅ Tournament isolation  
✅ Role-based permissions (Owner/Admin/User)  
✅ Optimistic locking for money transfers  
✅ Immutable transaction records

## Development Commands

```bash
npm run dev          # Start dev server
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Lint code
npm run db:generate  # Generate Prisma client
npm run db:push      # Push schema to database
npm run db:migrate   # Run migrations
npm run db:studio    # Open Prisma Studio
```

## Next Steps

- Implement tournament management APIs
- Implement club management APIs
- Implement money transfer APIs
- Implement player management APIs
- Implement command execution system
- Add email service integration
- Add WebSocket for real-time notifications

## Production Deployment

**Environment Variables:**
- Set strong `JWT_SECRET` and `REFRESH_SECRET`
- Configure `DATABASE_URL` for production CockroachDB cluster
- Set `NODE_ENV=production`
- Configure email service credentials

**Database:**
- Use CockroachDB Cloud (free tier available)
- Run migrations: `npm run db:migrate`

**Hosting Options:**
- Netlify (user's preference)
- Vercel
- Railway

## License

Private - ClubHub eFootball Platform
