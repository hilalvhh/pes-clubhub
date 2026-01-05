/**
 * Request Validation Utilities
 * Validates and sanitizes API request inputs
 */

import { NextRequest } from 'next/server';

/**
 * Parse and validate JSON body
 * Returns parsed body or throws error with user-friendly message
 */
export async function parseRequestBody<T = any>(
    request: NextRequest
): Promise<T> {
    try {
        const body = await request.json();
        return body as T;
    } catch (error) {
        throw new Error('Invalid JSON in request body.');
    }
}

/**
 * Extract and validate UUID from request
 */
export function validateUUID(value: string | null, fieldName: string = 'ID'): string {
    if (!value) {
        throw new Error(`${fieldName} is required.`);
    }

    const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(value)) {
        throw new Error(`Invalid ${fieldName} format.`);
    }

    return value;
}

/**
 * Extract and validate query parameter
 */
export function getQueryParam(
    request: NextRequest,
    paramName: string,
    required: boolean = false
): string | null {
    const { searchParams } = new URL(request.url);
    const value = searchParams.get(paramName);

    if (required && !value) {
        throw new Error(`Query parameter '${paramName}' is required.`);
    }

    return value;
}

/**
 * Extract and validate numeric query parameter
 */
export function getNumericQueryParam(
    request: NextRequest,
    paramName: string,
    defaultValue?: number,
    min?: number,
    max?: number
): number {
    const value = getQueryParam(request, paramName, false);

    if (!value) {
        if (defaultValue !== undefined) {
            return defaultValue;
        }
        throw new Error(`Query parameter '${paramName}' is required.`);
    }

    const num = parseInt(value, 10);

    if (isNaN(num)) {
        throw new Error(`Query parameter '${paramName}' must be a number.`);
    }

    if (min !== undefined && num < min) {
        throw new Error(`Query parameter '${paramName}' must be at least ${min}.`);
    }

    if (max !== undefined && num > max) {
        throw new Error(`Query parameter '${paramName}' must be at most ${max}.`);
    }

    return num;
}

/**
 * Validate required fields in object
 */
export function validateRequiredFields<T extends Record<string, any>>(
    obj: T,
    requiredFields: (keyof T)[]
): void {
    for (const field of requiredFields) {
        if (obj[field] === undefined || obj[field] === null || obj[field] === '') {
            throw new Error(`Field '${String(field)}' is required.`);
        }
    }
}

/**
 * Sanitize string input (trim and limit length)
 */
export function sanitizeString(
    value: string | undefined,
    maxLength: number = 1000
): string {
    if (!value) return '';

    return value.trim().substring(0, maxLength);
}
