import type { Response } from "express";

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: ApiErrorDetail[] = [],
  ) {
    super(message);
  }
}

export function sendApiError(res: Response, status: number, code: string, message: string, details: ApiErrorDetail[] = []): void {
  res.status(status).json({
    success: false,
    error: { code, message, details },
  });
}

export function sendApiSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, ...data });
}
