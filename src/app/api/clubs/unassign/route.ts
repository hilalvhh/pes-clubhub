/**
 * Club Unassign Endpoint
 * POST /api/clubs/unassign - Remove club ownership
 */

import { POST as assignPost } from '../assign/route';

// Re-export the POST handler from assign/route.ts
// The routing logic is handled there
export const POST = assignPost;
