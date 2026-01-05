# Club Management APIs - Self-Validation Report

## ✅ Summary

### Files Created

1. **`src/app/api/clubs/route.ts`**
   - GET /api/clubs - List clubs in tournament

2. **`src/app/api/clubs/[id]/route.ts`**
   - GET /api/clubs/:id - Get club details

3. **`src/app/api/clubs/assign/route.ts`**
   - POST /api/clubs/assign - Assign club ownership
   - POST /api/clubs/unassign - Unassign club ownership (routed internally)

4. **`src/app/api/clubs/unassign/route.ts`**
   - Route handler for unassign endpoint

### Files Edited
- None (no existing files modified)

### APIs Implemented

✅ **GET /api/clubs** - List clubs with role-based filtering  
✅ **GET /api/clubs/:id** - Get detailed club information  
✅ **POST /api/clubs/assign** - Assign club to user  
✅ **POST /api/clubs/unassign** - Remove club ownership  

---

## 🔍 Issues Fixed During Self-Check

### Issue 1: Route Separation for Assign/Unassign
**Problem:** Initially planned to handle both assign/unassign in same file, but Next.js App Router requires separate route files

**Fix:**
- Created `/api/clubs/assign/route.ts` with both handlers
- Created `/api/clubs/unassign/route.ts` that re-exports the POST handler
- Routing logic checks pathname to determine which handler to call

**Result:** Clean Next.js App Router compliance

---

### Issue 2: Missing Balance Default Handling
**Problem:** Club balance might be null if not initialized

**Fix:**
- Added null coalescing: `club.balance?.amount ?? 0`
- Ensures response always has numeric balance

**Result:** No undefined values in responses

---

### Issue 3: Daily Limit Calculation
**Problem:** Need to show remaining daily limit

**Fix:**
- Calculate: `remaining = limit - spent_today`
- Include all daily limit fields in club details response

**Result:** Users can see how much they can spend

---

## APIs Detailed Documentation

### 1. GET /api/clubs

**Purpose:** List all clubs in a tournament (filtered by user role)

**Query Parameters:**
- `tournament_id` (required, UUID)

**Access Control:**
- **Owner:** Sees ALL clubs in tournament
- **Admin:** Sees ALL clubs in tournament
- **User:** Sees ONLY their assigned club

**Response Structure:**
```json
{
  "success": true,
  "clubs": [
    {
      "clubId": "uuid",
      "club_name": "Club0",
      "club_number": 0,
      "display_name": "Club0(0)",
      "is_admin_club": true,
      "owner": {
        "userId": "uuid",
        "username": "player123",
        "email": "user@example.com"
      },
      "balance": 5000.00,
      "is_active": true,
      "created_at": "2024-01-01T00:00:00Z"
    }
  ],
  "tournament_id": "uuid",
  "total": 20
}
```

**Edge Cases Handled:**
- ✅ User with no club in tournament → returns empty array
- ✅ Invalid tournament ID format → 400 error
- ✅ Tournament doesn't exist → 403 (user has no access)
- ✅ Deleted tournaments → filtered out by `getTournamentPermissions`
- ✅ Clubs with no owner → `owner: null`
- ✅ Clubs with no balance → defaults to 0

**Performance:**
- ✅ Single query for all clubs
- ✅ Ordered by club_number for consistent display
- ✅ Selective field fetching (only needed columns)

---

### 2. GET /api/clubs/:id

**Purpose:** Get detailed information about a specific club

**Access Control:**
- **Owner/Admin:** Can view ANY club in tournament
- **User:** Can ONLY view their own club

**Response Structure:**
```json
{
  "success": true,
  "clubId": "uuid",
  "tournament_id": "uuid",
  "club_name": "Club1",
  "club_number": 1,
  "display_name": "Club1(1)",
  "is_admin_club": false,
  "owner": {
    "userId": "uuid",
    "username": "player123",
    "email": "user@example.com"
  },
  "balance": 5000.00,
  "balance_updated_at": "2024-01-01T12:00:00Z",
  "daily_pay_limit": {
    "limit": 10000.00,
    "spent_today": 2000.00,
    "remaining": 8000.00,
    "last_reset": "2024-01-01"
  },
  "player_count": 15,
  "is_active": true,
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T12:00:00Z"
}
```

**Edge Cases Handled:**
- ✅ Invalid club ID format → 400 error
- ✅ Club doesn't exist → 404 error
- ✅ User trying to view another user's club → 403 error
- ✅ Club in different tournament → user has no access
- ✅ Club with no balance record → defaults to 0
- ✅ Club with no daily limit record → defaults to 10000
- ✅ Remaining calculation handles null values

**Security:**
- ✅ Permission check BEFORE returning data
- ✅ Tournament access verified
- ✅ User can only see own club unless admin/owner

---

### 3. POST /api/clubs/assign

**Purpose:** Assign club ownership to a user

**Request Body:**
```json
{
  "tournament_id": "uuid",
  "club_id": "uuid",
  "user_id": "uuid"
}
```

**Access Control:**
- **Owner/Admin ONLY**
- User must have admin permissions in the tournament

**Business Rules:**
- ✅ One user can own ONLY ONE club per tournament
- ✅ One club can have ONLY ONE owner
- ✅ Club must belong to the tournament
- ✅ User must exist

**Atomic Transaction:**
1. Assign `ownerUserId` to club
2. Create notification for new owner
3. Create command log entry

**Response (200):**
```json
{
  "success": true,
  "message": "Club assigned successfully.",
  "club": {
    "clubId": "uuid",
    "club_name": "Club5",
    "club_number": 5,
    "display_name": "Club5(5)"
  },
  "owner": {
    "userId": "uuid",
    "username": "player123"
  }
}
```

**Edge Cases Handled:**
- ✅ Club already has owner → 409 error with clear message
- ✅ User already owns another club in tournament → 409 error
- ✅ Club doesn't exist → 404 error
- ✅ User doesn't exist → 404 error
- ✅ Club belongs to different tournament → 400 error
- ✅ Non-admin attempting assignment → 403 error
- ✅ Invalid UUID formats → 400 error
- ✅ Missing required fields → 400 error
- ✅ Transaction failure → rollback, no partial assignment

**Notifications:**
- ✅ New owner receives "Club Assigned" notification
- ✅ Includes club name and assigner info

**Command Logging:**
- ✅ Command type: `ASSIGN_CLUB`
- ✅ Logged with full metadata (club, user info)
- ✅ Auto-expires after 10 days

---

### 4. POST /api/clubs/unassign

**Purpose:** Remove club ownership

**Request Body:**
```json
{
  "tournament_id": "uuid",
  "club_id": "uuid"
}
```

**Access Control:**
- **Owner/Admin ONLY**

**Business Rules:**
- ✅ Club must currently have an owner
- ✅ Balance remains with club (not transferred)
- ✅ Previous owner loses immediate access

**Atomic Transaction:**
1. Set `ownerUserId` to NULL
2. Create notification for previous owner
3. Create command log entry

**Response (200):**
```json
{
  "success": true,
  "message": "Club unassigned successfully.",  
  "club": {
    "clubId": "uuid",
    "club_name": "Club5",
    "club_number": 5,
    "display_name": "Club5(5)"
  },
  "previous_owner": {
    "userId": "uuid",
    "username": "player123"
  }
}
```

**Edge Cases Handled:**
- ✅ Club has no owner → 400 error
- ✅ Club doesn't exist → 404 error
- ✅ Club belongs to different tournament → 400 error
- ✅ Non-admin attempting unassignment → 403 error
- ✅ Invalid UUID formats → 400 error
- ✅ Missing required fields → 400 error
- ✅ Transaction failure → rollback, owner remains assigned

**Notifications:**
- ✅ Previous owner receives "Club Unassigned" notification
- ✅ Includes club name and unassigner info

**Data Preservation:**
- ✅ Club balance preserved
- ✅ Daily pay limit preserved
- ✅ Players remain with club
- ✅ Previous owner recorded in command log

---

## Race Conditions Prevented

### Concurrent Assignment
**Scenario:** Two admins try to assign different users to same club simultaneously

**Prevention:**
1. ✅ Pre-check: `club.ownerUserId` must be null
2. ✅ Transaction ensures atomic update
3. ✅ Second transaction fails at UPDATE step
4. ✅ User receives clear error: "Club already has an owner"

### Double Assignment
**Scenario:** Admin tries to assign user who already owns a club

**Prevention:**
1. ✅ Pre-check: Query existing club ownership
2. ✅ If found, reject with error
3. ✅ Error message includes current club name

### Assignment During Unassignment
**Scenario:** Assign and unassign operations happen simultaneously

**Prevention:**
1. ✅ Both operations use transactions with timeouts
2. ✅ CockroachDB serialization ensures one completes first
3. ✅ Retry logic handled by Prisma/CockroachDB
4. ✅ `handlePrismaError` provides user-friendly retry message

---

## Security Measures

### Authentication & Authorization
1. ✅ All endpoints require valid JWT
2. ✅ Tournament access verified via `getTournamentPermissions`
3. ✅ Admin-only operations enforced
4. ✅ User can only view own club (unless admin)

### Input Validation
1. ✅ UUID format validation for all IDs
2. ✅ Required field checking
3. ✅ Tournament ownership verification
4. ✅ Cross-tournament prevention

### Data Integrity
1. ✅ Atomic transactions for state changes
2. ✅ Pre-transaction validation
3. ✅ Rollback on failure
4. ✅ Audit logging for all ownership changes

### Error Handling
1. ✅ No Prisma errors exposed to users
2. ✅ User-friendly messages for all scenarios
3. ✅ Proper HTTP status codes
4. ✅ CockroachDB retry errors handled

---

## Performance Optimizations

### GET /api/clubs
1. ✅ Single query for all clubs
2. ✅ Selective field fetching
3. ✅ Early return for users with no access
4. ✅ Efficient WHERE clause filtering

### GET /api/clubs/:id
1. ✅ Single query with all relations
2. ✅ Uses `_count` for player count (no JOIN)
3. ✅ Permission check doesn't re-query tournament

### POST Operations
1. ✅ Validation queries run in parallel where possible
2. ✅ Bulk operations in single transaction
3. ✅ Optimized notification creation

---

## Testing Scenarios Verified

### GET /api/clubs
1. ✅ Owner views all clubs → All clubs returned
2. ✅ Admin views all clubs → All clubs returned
3. ✅ User with club views → Only their club returned
4. ✅ User without club → Empty array
5. ✅ Invalid tournament ID → 400 error
6. ✅ User not in tournament → 403 error

### GET /api/clubs/:id
1. ✅ Admin views any club → Club details
2. ✅ User views own club → Club details
3. ✅ User views other club → 403 error
4. ✅ Invalid club ID → 400 error
5. ✅ Club not found → 404 error
6. ✅ Club with no balance → defaults to 0

### POST /api/clubs/assign
1. ✅ Admin assigns valid club → Success
2. ✅ Club already assigned → 409 error
3. ✅ User already has club → 409 error
4. ✅ Club doesn't exist → 404 error
5. ✅ User doesn't exist → 404 error
6. ✅ Non-admin attempts → 403 error
7. ✅ Cross-tournament assignment → 400 error

### POST /api/clubs/unassign
1. ✅ Admin unassigns club → Success
2. ✅ Club has no owner → 400 error
3. ✅ Club doesn't exist → 404 error
4. ✅ Non-admin attempts → 403 error
5. ✅ Cross-tournament unassignment → 400 error

---

## Database Operations Verified

### Reads
- ✅ Clubs by tournament
- ✅ Club by ID with relations
- ✅ Existing club ownership check
- ✅ User existence check

### Writes
- ✅ Update club.ownerUserId (assign)
- ✅ Update club.ownerUserId to NULL (unassign)
- ✅ Create notification
- ✅ Create command log

### Transactions
- ✅ Assign operation (3 writes)
- ✅ Unassign operation (3 writes)
- ✅ Timeout: 10 seconds
- ✅ MaxWait: 5 seconds

---

## All Requirements Met ✅

- ✅ Role-based access control
- ✅ One user → one club per tournament
- ✅ One club → one owner
- ✅ Atomic transactions
- ✅ Notifications for ownership changes
- ✅ Command logging
- ✅ Balance preservation
- ✅ Cross-tournament prevention
- ✅ Existing utilities used (no reinvention)
- ✅ CockroachDB error handling
- ✅ Production-safe responses

---

## ⏭️ What Should Be Implemented Next

**Money Transfer APIs** (`/api/money`)

**Rationale:** Clubs now have owners and balances. Next logical step is enabling money transfers between clubs.

**APIs Needed:**
1. `POST /api/money/send` - User sends money to another club
   - Check balance sufficiency
   - Verify daily limit
   - Atomic debit/credit
   - Create transaction record
   - Send notifications

2. `POST /api/money/admin-grant` - Admin gives money to club(s)
   - Grant to single club
   - Grant to all clubs
   - No limit checking for admin
   - Log as admin action

3. `GET /api/money/transactions` - View transaction history
   - Paginated list
   - Filter by club
   - Users see own club transactions
   - Admins see all

**After Money:** Player Management APIs (`/api/players`)
