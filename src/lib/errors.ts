/**
 * Error Response Utilities
 * Provides consistent error handling and user-friendly messages
 */

import { NextResponse } from 'next/server';
import { PrismaClientKnownRequestError, PrismaClientValidationError } from '@prisma/client/runtime/library';

/**
 * Standard error response format
 */
export function errorResponse(
    message: string,
    status: number = 400,
    code?: string
) {
    return NextResponse.json(
        {
            error: message,
            ...(code && { code }),
        },
        { status }
    );
}

/**
 * Handle Prisma errors and return user-friendly messages
 */
export function handlePrismaError(error: any): NextResponse {
    // Prisma known errors
    if (error instanceof PrismaClientKnownRequestError) {
        switch (error.code) {
            case 'P2002': // Unique constraint violation
                return errorResponse('This value already exists.', 409);

            case 'P2025': // Record not found
                return errorResponse('Record not found.', 404);

            case 'P2003': // Foreign key constraint failed
                return errorResponse('Related record not found.', 400);

            case 'P2034': // Transaction conflict (CockroachDB retry)
                return errorResponse('Operation conflict. Please try again.', 409);

            default:
                console.error('[Prisma Error]', error.code, error.message);
                return errorResponse('A database error occurred.', 500);
        }
    }

    // Prisma validation errors
    if (error instanceof PrismaClientValidationError) {
        return errorResponse('Invalid data provided.', 400);
    }

    // Unknown errors
    console.error('[Unknown Error]', error);
    return errorResponse('An unexpected error occurred.', 500);
}

/**
 * Validation error response
 */
export function validationError(field: string, message: string) {
    return NextResponse.json(
        {
            error: message,
            field,
        },
        { status: 400 }
    );
}

/**
 * Unauthorized error
 */
export function unauthorizedError(message: string = 'Unauthorized. Please log in.') {
    return errorResponse(message, 401);
}

/**
 * Forbidden error
 */
export function forbiddenError(message: string = 'You do not have permission to perform this action.') {
    return errorResponse(message, 403);
}

/**
 * Rate limit error
 */
export function rateLimitError(waitTime: number) {
    return NextResponse.json(
        {
            error: `Please wait ${waitTime} seconds before trying again.`,
            waitTime,
        },
        { status: 429 }
    );
}

/**
 * Success response
 */
export function successResponse(data: any, status: number = 200) {
    return NextResponse.json(
        {
            success: true,
            ...data,
        },
        { status }
    );
}
