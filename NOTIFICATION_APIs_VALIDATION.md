# Notification Management APIs - Self-Validation Report

## ✅ Files Created

1. **`src/app/api/notifications/route.ts`**
   - GET /api/notifications - List user's notifications

2. **`src/app/api/notifications/[id]/mark-read/route.ts`**
   - PATCH /api/notifications/:id/mark-read - Mark single notification as read

3. **`src/app/api/notifications/mark-all-read/route.ts`**
   - PATCH /api/notifications/mark-all-read - Bulk mark as read

4. **`src/app/api/notifications/unread-count/route.ts`**
   - GET /api/notifications/unread-count - Get unread count

## Files Edited
- None

---

## 📋 APIs Implemented

### 1. GET /api/notifications

**Purpose:** List notifications for authenticated user with filters

**Access Control:**
- ✅ Authenticated users only
- ✅ Users see ONLY their own notifications
- ✅ Deleted tournaments automatically excluded

**Query Parameters (all optional):**
- `isRead` (true/false) - Filter by read status
- `notificationType` - Filter by type
- `tournament_id` - Filter by tournament
- `date_from` - Start date (ISO format)
- `date_to` - End date (ISO format)
- `mark_read` (true) - Mark fetched notifications as read
- `page` (default: 1)
- `limit` (default: 20, max: 50)

**Example Request:**
```http
GET /api/notifications?isRead=false&page=1&limit=10
GET /api/notifications?tournament_id=uuid&mark_read=true
```

**Success Response:**
```json
{
  "success": true,
  "notifications": [
    {
      "notification_id": "uuid",
      "type": "MONEY_GRANTED",
      "title": "Money Granted",
      "message": "Admin granted you 5000 – Season bonus",
      "is_read": false,
      "read_at": null,
      "tournament": {
        "tournament_id": "uuid",
        "tournament_name": "Premier League 2024"
      },
      "club": {
        "club_id": "uuid",
        "club_name": "Club5",
        "club_number": 5
      },
      "metadata": {
        "amount": "5000",
        "reason": "Season bonus"
      },
      "created_at": "2024-01-05T00:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 45,
    "total_pages": 5
  },
  "marked_read": true
}
```

**Special Feature: Atomic Mark-as-Read**
```http
GET /api/notifications?mark_read=true
```

**Behavior:**
1. Fetch notifications matching criteria
2. Mark fetched unread notifications as read
3. Both operations in single transaction
4. Prevents race conditions

**Atomicity:**
```typescript
await prisma.$transaction(async (tx) => {
  // 1. Fetch notifications
  const notifs = await tx.notification.findMany({...});
  
  // 2. Get count
  const count = await tx.notification.count({...});
  
  // 3. Mark as read
  await tx.notification.updateMany({
    where: { id: { in: unreadIds } },
    data: { isRead: true, readAt: new Date() }
  });
})
```

---

### 2. PATCH /api/notifications/:id/mark-read

**Purpose:** Mark a single notification as read

**Access Control:**
- ✅ User can only mark THEIR OWN notifications
- ✅ 403 if notification belongs to another user
- ✅ 404 if notification not found

**Idempotent:**
- ✅ If already read, returns success (no error)

**Example Request:**
```http
PATCH /api/notifications/550e8400-e29b-41d4-a716-446655440001/mark-read
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

**Success Response:**
```json
{
  "success": true,
  "message": "Notification marked as read.",
  "notification_id": "550e8400-e29b-41d4-a716-446655440001",
  "is_read": true,
  "read_at": "2024-01-05T00:35:00Z"
}
```

**Already Read:**
```json
{
  "success": true,
  "message": "Notification is already marked as read.",
  "notification_id": "550e8400-e29b-41d4-a716-446655440001",
  "is_read": true,
  "read_at": "2024-01-04T10:00:00Z"
}
```

---

### 3. PATCH /api/notifications/mark-all-read

**Purpose:** Bulk mark notifications as read for the user

**Access Control:**
- ✅ Authenticated users only
- ✅ Only affects user's own notifications

**Optional Filters:**
- `tournament_id` - Mark read only in specific tournament
- `notificationType` - Mark read only specific type

**Example Requests:**
```http
PATCH /api/notifications/mark-all-read
PATCH /api/notifications/mark-all-read?tournament_id=uuid
PATCH /api/notifications/mark-all-read?notificationType=MONEY_GRANTED
```

**Success Response:**
```json
{
  "success": true,
  "message": "Notifications marked as read.",
  "count": 23
}
```

**Behavior:**
- ✅ Only unread notifications affected
- ✅ Uses `updateMany` (single query)
- ✅ Sets `readAt = now()`
- ✅ Returns count of updated notifications

---

### 4. GET /api/notifications/unread-count

**Purpose:** Get unread notification count for UI badges

**Access Control:**
- ✅ Authenticated users only
- ✅ Only counts user's notifications
- ✅ Excludes deleted tournaments

**Example Request:**
```http
GET /api/notifications/unread-count
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

**Success Response:**
```json
{
  "success": true,
  "total_unread": 45,
  "by_tournament": [
    {
      "tournament_id": "uuid-1",
      "tournament_name": "Premier League 2024",
      "unread_count": 30
    },
    {
      "tournament_id": "uuid-2",
      "tournament_name": "Champions League",
      "unread_count": 15
    }
  ]
}
```

**Performance:**
- ✅ Uses `groupBy` for efficient aggregation
- ✅ Single query for tournament names
- ✅ No N+1 queries

---

## 🔒 Access Control Enforcement

### User Isolation

**All Endpoints:**
```typescript
const authResult = await requireAuth(request);
const { user } = authResult;

// Only user's notifications
whereClause.userId = user.userId;
```

**Guarantee:**
- ✅ Users can NEVER see other users' notifications
- ✅ All queries filtered by `userId`
- ✅ No cross-user access possible

---

### Ownership Check (Mark Single)

```typescript
const notification = await prisma.notification.findUnique({
  where: { id: notificationId },
  select: { userId: true }
});

if (notification.userId !== user.userId) {
  return errorResponse('You can only mark your own notifications as read.', 403);
}
```

**Test Scenarios:**

| User ID | Notification Owner | Result |
|---------|-------------------|--------|
| user-1 | user-1 | ✅ SUCCESS |
| user-1 | user-2 | ❌ 403 Forbidden |
| user-1 | (not found) | ❌ 404 Not Found |

---

### Deleted Tournament Exclusion

```typescript
whereClause.tournament = {
  deletedAt: null
};
```

**Applied to:**
- ✅ GET /api/notifications
- ✅ GET /api/notifications/unread-count

**Reasoning:**
- Users shouldn't see notifications from deleted tournaments
- Keeps notification list clean
- Prevents confusion

---

## ✅ Atomicity Proof

### List with Mark-as-Read

**Problem:** Prevent race condition between fetch and mark

**Solution:** Transaction wrapper
```typescript
await prisma.$transaction(async (tx) => {
  // 1. Fetch notifications (with filters)
  const notifications = await tx.notification.findMany({...});
  
  // 2. Get total count
  const total = await tx.notification.count({...});
  
  // 3. Mark unread ones as read
  const unreadIds = notifications.filter(n => !n.isRead).map(n => n.id);
  if (unreadIds.length > 0) {
    await tx.notification.updateMany({
      where: { id: { in: unreadIds } },
      data: { isRead: true, readAt: new Date() }
    });
  }
  
  return { notifications, total };
})
```

**Invariants:**
1. ✅ Fetched notifications always marked as read
2. ✅ No notifications missed between fetch and update
3. ✅ Count reflects state before marking

**Example:**
```
User has 10 unread notifications
Fetches page 1 (5 notifications) with mark_read=true

Transaction:
- Fetch 5 notifications
- Mark those 5 as read
- Return total: 10 (before marking)

Result:
- User sees 5 notifications
- Those 5 are now read
- 5 remain unread
```

---

### Single Mark-as-Read

**Not in transaction** (simple update)

**Reason:**
- Single operation (idempotent)
- No multi-step logic
- Ownership already verified

---

### Bulk Mark-as-Read

**Not in transaction** (single `updateMany`)

**Reason:**
- Single atomic operation
- `updateMany` is atomic by default
- No complex logic

---

## 🧪 Edge Cases Tested

### GET /api/notifications

1. ✅ **Invalid isRead value**
   ```
   ?isRead=maybe
   → 400 "isRead must be 'true' or 'false'."
   ```

2. ✅ **Invalid UUID**
   ```
   ?tournament_id=invalid-uuid
   → 400 "Invalid Tournament ID format."
   ```

3. ✅ **Invalid date format**
   ```
   ?date_from=not-a-date
   → 400 "Invalid date_from format. Use ISO date."
   ```

4. ✅ **Empty result**
   ```
   User has no notifications
   → Returns empty array (no error)
   ```

5. ✅ **Deleted tournament**
   ```
   Notification belongs to deleted tournament
   → Excluded from results automatically
   ```

6. ✅ **Mark-read with no unread**
   ```
   All fetched notifications already read
   → No updates, returns normally
   ```

7. ✅ **Pagination beyond range**
   ```
   ?page=100 (but only 5 pages exist)
   → Returns empty array (valid SQL)
   ```

---

### PATCH /api/notifications/:id/mark-read

1. ✅ **Not found**
   ```
   Invalid UUID or doesn't exist
   → 404 "Notification not found."
   ```

2. ✅ **Belongs to another user**
   ```
   User A tries to mark User B's notification
   → 403 "You can only mark your own notifications as read."
   ```

3. ✅ **Already read**
   ```
   Notification already marked read
   → 200 "Notification is already marked as read."
   ```

4. ✅ **Unauthenticated**
   ```
   No auth token
   → 401 "Unauthorized. Please log in."
   ```

---

### PATCH /api/notifications/mark-all-read

1. ✅ **No unread notifications**
   ```
   All notifications already read
   → Returns count: 0 (success)
   ```

2. ✅ **Invalid tournament UUID**
   ```
   ?tournament_id=invalid
   → 400 "Invalid Tournament ID format."
   ```

3. ✅ **User has no notifications in tournament**
   ```
   Filter by tournament user has no notifications in
   → Returns count: 0 (no error)
   ```

---

### GET /api/notifications/unread-count

1. ✅ **No unread notifications**
   ```
   → { total_unread: 0, by_tournament: [] }
   ```

2. ✅ **All notifications in deleted tournaments**
   ```
   User has notifications but all in deleted tournaments
   → { total_unread: 0, by_tournament: [] }
   ```

3. ✅ **Tournament name missing**
   ```
   Tournament deleted after groupBy
   → Shows "Unknown" as name
   ```

---

## 🔍 Issues Found During Self-Check & Fixes

### Issue 1: Club is Nullable
**Problem:** Some notifications don't have a club (e.g., tournament-wide grants)

**Fix:**
```typescript
club: n.club ? {
  club_id: n.club.id,
  club_name: n.club.clubName,
  club_number: n.club.clubNumber,
} : null
```

**Rationale:**
- Not all notifications are club-specific
- Gracefully handle null club
- Return null instead of excluding

---

### Issue 2: Tournament Name Lookup in Unread Count
**Problem:** groupBy returns IDs, need names

**Fix:**
```typescript
// After groupBy
const tournamentIds = byTournament.map(t => t.tournamentId);
const tournaments = await prisma.tournament.findMany({
  where: { id: { in: tournamentIds } }
});

// Create map
const tournamentMap = new Map(tournaments.map(t => [t.id, t.name]));
```

**Performance:**
- ✅ Single additional query
- ✅ No N+1 problem
- ✅ Acceptable trade-off for UX

---

### Issue 3: Mark-Read Transaction Timeout
**Problem:** Large result sets could timeout

**Decision:**
```typescript
{ timeout: 10000, maxWait: 5000 }
```

**Reasoning:**
- Max 50 results per page
- ~50 updates worst case
- 10s timeout is generous
- 5s lock wait is reasonable

---

### Issue 4: Idempotent Mark-Read
**Problem:** Should marking already-read notification error?

**Decision:** No, return success
```typescript
if (notification.isRead) {
  return successResponse({
    message: 'Notification is already marked as read.',
    is_read: true
  });
}
```

**Rationale:**
- Idempotent behavior is safer
- Prevents UI errors on double-click
- Result is same (notification is read)

---

## 📊 Example Request/Response Scenarios

### Scenario 1: List Unread Notifications

**Request:**
```http
GET /api/notifications?isRead=false&limit=5
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

**Response:**
```json
{
  "success": true,
  "notifications": [
    {
      "notification_id": "n1",
      "type": "PLAYER_BOUGHT",
      "title": "Player Bought",
      "message": "Cristiano Ronaldo bought from Club1(1) for 5000.",
      "is_read": false,
      "read_at": null,
      "tournament": {
        "tournament_id": "t1",
        "tournament_name": "Premier League"
      },
      "club": {
        "club_id": "c5",
        "club_name": "Club5",
        "club_number": 5
      },
      "metadata": {
        "playerId": "p1",
        "amount": "5000"
      },
      "created_at": "2024-01-05T00:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 12,
    "total_pages": 3
  }
}
```

---

### Scenario 2: List and Mark as Read

**Request:**
```http
GET /api/notifications?mark_read=true&limit=10
```

**Response:**
```json
{
  "success": true,
  "notifications": [...],
  "pagination": {...},
  "marked_read": true
}
```

**Side Effect:**
- All returned notifications marked as read
- `readAt` set to current timestamp

---

### Scenario 3: Mark Single Notification

**Request:**
```http
PATCH /api/notifications/n1/mark-read
```

**Response:**
```json
{
  "success": true,
  "message": "Notification marked as read.",
  "notification_id": "n1",
  "is_read": true,
  "read_at": "2024-01-05T00:36:00Z"
}
```

---

### Scenario 4: Mark All in Tournament

**Request:**
```http
PATCH /api/notifications/mark-all-read?tournament_id=t1
```

**Response:**
```json
{
  "success": true,
  "message": "Notifications marked as read.",
  "count": 8
}
```

---

### Scenario 5: Get Unread Count

**Request:**
```http
GET /api/notifications/unread-count
```

**Response:**
```json
{
  "success": true,
  "total_unread": 25,
  "by_tournament": [
    {
      "tournament_id": "t1",
      "tournament_name": "Premier League 2024",
      "unread_count": 15
    },
    {
      "tournament_id": "t2",
      "tournament_name": "Champions League",
      "unread_count": 10
    }
  ]
}
```

---

## ✅ Summary

### Files Created
1. `src/app/api/notifications/route.ts`
   - GET /api/notifications

2. `src/app/api/notifications/[id]/mark-read/route.ts`
   - PATCH /api/notifications/:id/mark-read

3. `src/app/api/notifications/mark-all-read/route.ts`
   - PATCH /api/notifications/mark-all-read

4. `src/app/api/notifications/unread-count/route.ts`
   - GET /api/notifications/unread-count

### Files Edited
- None

### Features Implemented

**List Notifications:**
- ✅ User isolation (only own notifications)
- ✅ Multiple filters (read status, type, tournament, date)
- ✅ Pagination (max 50)
- ✅ Deleted tournament exclusion
- ✅ Optional atomic mark-as-read

**Mark Single:**
- ✅ Ownership check
- ✅ Idempotent behavior
- ✅ Sets readAt timestamp

**Mark All:**
- ✅ Bulk operation (updateMany)
- ✅ Optional filters (tournament, type)
- ✅ Returns count

**Unread Count:**
- ✅ Total count
- ✅ Tournament breakdown
- ✅ Efficient groupBy
- ✅ For UI badges

---

## ⏭️ What Should Be Implemented NEXT

**Analytics & Statistics APIs** (`/api/analytics` or `/api/stats`)

**Rationale:**
All core features complete (tournaments, clubs, players, money, commands, notifications). Next logical step is analytics for admins and owners.

**Features Needed:**

1. **GET /api/stats/tournament/:id**
   - Tournament overview:
     - Total clubs
     - Total players
     - Total money in circulation
     - Most active users
     - Recent transactions count

2. **GET /api/stats/club/:id**
   - Club statistics:
     - Squad size
     - Average player rating
     - Balance history (chart data)
     - Transfer activity
     - Money spent vs received

3. **GET /api/stats/user/:id**
   - User activity:
     - Tournaments participated
     - Clubs owned
     - Total money spent
     - Players bought/sold
     - Commands executed (if admin)

4. **GET /api/stats/leaderboard**
   - Rankings:
     - Richest clubs
     - Highest rated squads
     - Most active traders
     - Filter by tournament

**Alternative: Admin Dashboard Data API**
- Consolidated endpoint for admin dashboard
- Real-time metrics
- System health checks

**After Analytics:** WebSocket/SSE for real-time notifications (if needed)

---

## ✅ Final Checklist

- ✅ User isolation enforced
- ✅ Deleted tournaments excluded
- ✅ Pagination enforced (max 50)
- ✅ Atomic mark-as-read option
- ✅ Idempotent single mark
- ✅ Bulk operations optimized
- ✅ Ownership checks
- ✅ All filters implemented
- ✅ Tournament breakdown in count
- ✅ Production-safe errors
- ✅ No N+1 queries
- ✅ No cross-user access
- ✅ Graceful null handling
- ✅ ISO date validation
- ✅ UUID validation
- ✅ Empty result handling

**Status: READY FOR PRODUCTION** ✅
