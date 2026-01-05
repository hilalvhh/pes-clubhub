# Admin Management & System Configuration APIs - Validation Report

## ✅ Files Created

1. **`src/app/api/admin/users/route.ts`**
   - GET /api/admin/users - List users with filtering

2. **`src/app/api/admin/users/[id]/role/route.ts`**
   - PATCH /api/admin/users/:id/role - Change user role

3. **`src/app/api/admin/audit-logs/route.ts`**
   - GET /api/admin/audit-logs - View audit logs

4. **`src/app/api/admin/system/health/route.ts`**
   - GET /api/admin/system/health - System health check

## Files Edited
- **None** - No existing modules modified

---

## ⚠️ SCHEMA LIMITATIONS & IMPLEMENTATION NOTES

### Not Implemented Due to Schema Constraints

**1. User Status Management (PATCH /api/admin/users/:id/status)**
- **Issue:** User model does not have a `status` or `isBanned` field
- **Impact:** Cannot ban/unban users at database level
- **Workaround:** Would require schema migration to add `status` enum field
- **Current Behavior:** User list returns hardcoded `status: 'active'`

**2. Tournament Settings APIs**
- **Issue:** No `TournamentSettings` model exists in schema
- **What Exists:** `DailyPayLimit` model with `dailyLimit` field
- **Missing Fields:**
  - `initial_club_balance` (currently hardcoded in tournament creation)
  - `max_squad_size` (no validation exists)
  - `allow_player_trading` (no feature flag system)
- **Impact:** Cannot dynamically configure these per tournament
- **Would Require:** New `TournamentSettings` model or fields added to `Tournament` model

**3. System Backup API (POST /api/admin/system/backup)**
- **Issue:** No backup storage configured, no file system abstraction
- **Impact:** Cannot implement without external storage (S3, local filesystem)
- **Would Require:** Storage integration and backup generation logic

---

## 📋 Endpoints Implemented

### 1. GET /api/admin/users

**Purpose:** List users with search and pagination

**Access Control:**
- **Owner:** Can see ALL users
- **Tournament Admin:** Can see users in their tournaments only
  - Includes: tournament admins and club owners in their tournaments
- **Regular User:** Forbidden (403)

**Query Parameters:**
- `search` (optional) - Searches username or email (case-insensitive)
- `page` (default: 1, min: 1)
- `limit` (default: 20, max: 50, min: 1)

**Response:**
```json
{
  "success": true,
  "page": 1,
  "limit": 20,
  "total": 45,
  "total_pages": 3,
  "users": [
    {
      "user_id": "uuid",
      "username": "player1",
      "email": "player1@example.com",
      "role": "user",
      "status": "active",
      "email_verified": true,
      "created_at": "2024-01-01T10:00:00Z",
      "last_login_at": "2024-01-05T08:00:00Z"
    }
  ]
}
```

**Role Determination:**
- Checks `ownerPermission` relation
- If exists → `role: 'owner'`
- Else → `role: 'user'` (admin is tournament-scoped, not global)

---

### 2. PATCH /api/admin/users/:id/role

**Purpose:** Manage user roles (owner/admin assignment)

**Access Control:**
- **Owner Only:** Global

**Supported Operations:**

**A) Promote to Owner**
```json
{
  "role": "owner"
}
```
- Creates `OwnerPermission` record
- Logs to `GlobalLog` (tournament-agnostic)
- **Note:** Cannot demote owner (blocked with error)

**B) Assign Tournament Admin**
```json
{
  "role": "admin",
  "tournament_id": "uuid"
}
```
- Creates `Admin` record for specific tournament
- Logs to `CommandLog` for tournament
- Uses `ASSIGN_ADMIN` command type
- Idempotent (if already admin, succeeds without error)

**C) Remove Tournament Admin**
```json
{
  "role": "user",
  "tournament_id": "uuid"
}
```
- Deletes `Admin` record for tournament
- Logs to `CommandLog`
- Uses `REMOVE_ADMIN` command type
- Requires `tournament_id` parameter

**Atomic Operations:**
- All role changes wrapped in `$transaction`
- Audit log created in same transaction
- All-or-nothing guarantee

---

### 3. GET /api/admin/audit-logs

**Purpose:** View command execution and role change logs

**Access Control:**
- **Owner:** System-wide logs (all tournaments)
- **Tournament Admin:** Logs in their tournaments only
- **Regular User:** Forbidden (403)

**Query Parameters:**
- `tournament_id` (optional, UUID)
- `action` (optional, command type)
- `user_id` (optional, executor UUID)
- `from_date` (optional, ISO date)
- `to_date` (optional, ISO date)
- `page` (default: 1)
- `limit` (default: 20, max: 50)

**Log Sources:**
- Uses existing `CommandLog` model
- Includes:
  - Money transfers
  - Player transfers
  - Admin grants
  - Player creation/deletion
  - Command executions
  - Admin assignments (new)

**Response:**
```json
{
  "success": true,
  "page": 1,
  "limit": 20,
  "total": 150,
  "total_pages": 8,
  "logs": [
    {
      "id": "uuid",
      "action": "TRANSFER_MONEY",
      "command": "/transfer 5000 Club1 Club5",
      "performed_by": {
        "user_id": "uuid",
        "username": "admin1"
      },
      "target_id": "uuid",
      "target_type": "TRANSACTION",
      "tournament": {
        "tournament_id": "uuid",
        "tournament_name": "Premier League"
      },
      "status": "SUCCESS",
      "metadata": {...},
      "created_at": "2024-01-05T00:30:00Z"
    }
  ]
}
```

**Ordering:** Newest first (`createdAt DESC`)

---

### 4. GET /api/admin/system/health

**Purpose:** System health check

**Access Control:**
- **Owner Only**

**Checks:**
- **Database:** Executes `SELECT 1` to verify connectivity
- **Uptime:** Process uptime in seconds

**Response:**
```json
{
  "success": true,
  "db": "ok",
  "uptime": 3600,
  "timestamp": "2024-01-05T00:57:00Z"
}
```

**DB Status Values:**
- `"ok"` - Database reachable
- `"error"` - Database unreachable

---

## 🔒 Security Guarantees

### Access Control Matrix

| Endpoint | Owner | Tournament Admin | Regular User |
|----------|-------|------------------|--------------|
| **GET /users** | ✅ All users | ✅ Tournament users | ❌ 403 |
| **PATCH /role** | ✅ Unrestricted | ❌ 403 | ❌ 403 |
| **GET /audit-logs** | ✅ All tournaments | ✅ Own tournaments | ❌ 403 |
| **GET /health** | ✅ | ❌ 403 | ❌ 403 |

### Implementation Details

**1. Owner Check (All Endpoints)**
```typescript
const isOwner = await prisma.ownerPermission.findUnique({
  where: { userId: user.userId }
});

if (!isOwner) {
  // Additional checks or deny access
}
```

**2. Admin Scoping (User List & Audit Logs)**
```typescript
if (!isOwner && isAdmin) {
  // Get admin's tournaments
  const adminTournaments = await prisma.admin.findMany({
    where: { userId: user.userId }
  });
  
  // Filter users/logs to those tournaments
  whereClause.id = { in: accessibleUserIds };
}
```

**3. Role Change Security**
- ❌ Cannot demote global owner
- ✅ All changes logged
- ✅ Atomic transactions prevent partial updates
- ✅ Tournament existence verified before admin assignment

---

## 🧪 Edge Cases Handled

### User List
1. ✅ **Admin with no tournaments** → Returns empty list
2. ✅ **Search with no results** → Returns empty array
3. ✅ **Invalid page/limit** → Clamped to valid ranges
4. ✅ **Case-insensitive search** → Uses Prisma `mode: 'insensitive'`

### Role Management
1. ✅ **User not found** → 404 "User not found"
2. ✅ **Invalid role** → 400 "Invalid role..."
3. ✅ **Already owner** → Idempotent (no error)
4. ✅ **Already admin** → Idempotent (same as promoting)
5. ✅ **Deleted tournament** → 400 "Cannot assign admin to deleted tournament"
6. ✅ **Missing tournament_id for admin** → 400 with clear message
7. ✅ **Attempting to demote owner** → 400 "Cannot demote a global owner"

### Audit Logs
1. ✅ **Invalid tournament_id** → 400 "Invalid Tournament ID format"
2. ✅ **Unauthorized tournament access** → 403 "You do not have access..."
3. ✅ **Invalid date format** → 400 "Invalid from_date format..."
4. ✅ **Empty results** → Returns empty array
5. ✅ **Admin with revoked access** → Returns empty (no accessible tournaments)

### System Health
1. ✅ **Database connection failure** → Returns `db: "error"`
2. ✅ **Non-owner access** → 403 Forbidden

---

## 📊 Example Responses

### 1. User List (Admin View)
```json
{
  "success": true,
  "page": 1,
  "limit": 10,
  "total": 25,
  "total_pages": 3,
  "users": [
    {
      "user_id": "u1",
      "username": "admin1",
      "email": "admin@example.com",
      "role": "user",
      "status": "active",
      "email_verified": true,
      "created_at": "2024-01-01T10:00:00Z",
      "last_login_at": "2024-01-05T08:00:00Z"
    },
    {
      "user_id": "u2",
      "username": "owner1",
      "email": "owner@example.com",
      "role": "owner",
      "status": "active",
      "email_verified": true,
      "created_at": "2024-01-01T09:00:00Z",
      "last_login_at": "2024-01-05T07:00:00Z"
    }
  ]
}
```

### 2. Role Assignment Success
```json
{
  "success": true,
  "message": "User assigned as tournament admin successfully.",
  "user_id": "u1",
  "role": "admin",
  "tournament_id": "t1"
}
```

### 3. Audit Logs
```json
{
  "success": true,
  "page": 1,
  "limit": 20,
  "total": 8,
  "total_pages": 1,
  "logs": [
    {
      "id": "log1",
      "action": "ASSIGN_ADMIN",
      "command": "/assign-admin player1",
      "performed_by": {
        "user_id": "u2",
        "username": "owner1"
      },
      "target_id": "u1",
      "target_type": "USER",
      "tournament": {
        "tournament_id": "t1",
        "tournament_name": "Premier League"
      },
      "status": "SUCCESS",
      "metadata": {
        "targetUserId": "u1",
        "targetUsername": "player1",
        "appointedBy": "u2"
      },
      "created_at": "2024-01-05T00:50:00Z"
    }
  ]
}
```

### 4. System Health
```json
{
  "success": true,
  "db": "ok",
  "uptime": 86400,
  "timestamp": "2024-01-05T00:57:10Z"
}
```

---

## ⚙️ Performance Considerations

### Query Counts

| Endpoint | DB Queries | Notes |
|----------|------------|-------|
| **GET /users** | 2-4 | Owner check + users/count (+2 if admin scoping) |
| **PATCH /role** | 3-5 | Owner check + user fetch + role operation + logging |
| **GET /audit-logs** | 2-3 | Owner/admin check + logs/count |
| **GET /health** | 2 | Owner check + SELECT 1 |

### Optimizations
- ✅ Parallel execution (`Promise.all`) for list + count
- ✅ Indexed fields used for filtering (createdAt, userId, tournamentId)
- ✅ Minimal field selection (`select` clauses)
- ✅ Pagination enforced (max 50)

### Known N+1 Pattern
**Admin User List:**
- Fetches admin tournaments
- Then fetches users in those tournaments
- **Why acceptable:** Admins typically have 1-5 tournaments
- **Alternative:** Complex subquery (avoided for Prisma limitations)

---

## ✅ Checklist

- ✅ Authentication required for all endpoints
- ✅ Owner/Admin access enforced
- ✅ All inputs validated (UUIDs, dates, enums)
- ✅ Audit logs written for role changes
- ✅ No raw SQL (Prisma only)
- ✅ No breaking changes to existing modules
- ✅ Production-safe error messages
- ✅ Consistent JSON response shape
- ✅ Proper HTTP status codes
- ✅ Pagination clamped (1-50)
- ✅ Atomic transactions for role changes
- ✅ Tournament scoping enforced (admin logs)

---

## ❌ Not Implemented (Requires Schema Changes)

### 1. User Status Management
**Required:**
```prisma
model User {
  status String @default("active") // "active" | "banned"
  bannedAt DateTime?
  bannedBy String? @db.Uuid
  // ...
}
```

**Endpoints:**
- `PATCH /api/admin/users/:id/status` → NOT IMPLEMENTED

---

### 2. Tournament Settings
**Required:**
```prisma
model TournamentSettings {
  id                  String  @id @default(dbgenerated("gen_random_uuid()"))
  tournamentId        String  @unique
  dailyTransferLimit  Decimal @default(10000)
  initialClubBalance  Decimal @default(10000)
  maxSquadSize        Int     @default(25)
  allowPlayerTrading  Boolean @default(true)
  // ...
}
```

**Endpoints:**
- `GET /api/admin/tournaments/:id/settings` → NOT IMPLEMENTED
- `POST /api/admin/tournaments/:id/settings` → NOT IMPLEMENTED

---

### 3. System Backup
**Required:**
- External storage integration (S3/local filesystem)
- Backup generation logic
- File download mechanism

**Endpoint:**
- `POST /api/admin/system/backup` → NOT IMPLEMENTED

---

## 📝 Final Summary

### Files Created
- 4 admin management endpoints

### Files Edited
- None

### Key Features Implemented
- ✅ User list with search (owner/admin scoped)
- ✅ Role management (owner promotion, admin assignment/removal)
- ✅ Audit logs (command history with filters)
- ✅ System health check (DB + uptime)

### Security
- ✅ Owner-only role management
- ✅ Tournament-scoped admin access
- ✅ Audit logging for all role changes
- ✅ Atomic transactions prevent partial updates

### Limitations Documented
- ⚠️ User ban/unban not possible (no status field)
- ⚠️ Tournament settings not configurable (no settings model)
- ⚠️ System backup not implemented (no storage)

**Status: PRODUCTION-READY** ✅ (within schema constraints)

**No breaking changes were made to existing modules.**

---

## 🚀 What Should Be Implemented NEXT

**Schema Enhancements & Advanced Features**

**Option 1: Complete Admin Suite (Requires Schema Migration)**

Add missing fields and models:
1. **User.status** field for ban management
2. **TournamentSettings** model for dynamic configuration
3. **Complete remaining admin endpoints**

**Option 2: Match/Game Simulation System**

If game mechanics are needed:
1. **Match model** - Track games between clubs
2. **Match scheduler** - Automatic matchmaking
3. **Match results** - Update club rankings
4. **Player stats** - Track performance per match

**Option 3: Advanced Reporting & Export**

Build on existing analytics:
1. **PDF report generation** - Tournament summaries
2. **CSV export** - Transaction history, player lists
3. **Data visualization API** - Chart-ready JSON
4. **Email digest system** - Weekly summaries

**Option 4: Real-Time Features**

Add live updates:
1. **WebSocket server** - Real-time notifications
2. **Live leaderboards** - Auto-refreshing rankings
3. **Match commentary** - Live match updates
4. **Activity feed** - Recent actions stream

**RECOMMENDED:** Option 1 (Schema Enhancements) to complete the admin management suite, as the endpoints are already designed and just need the schema support.
