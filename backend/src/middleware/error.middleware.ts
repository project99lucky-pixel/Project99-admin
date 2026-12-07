import type { NextFunction, Request, Response } from "express";

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: "Endpoint not found.",
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      message: "Malformed JSON request body.",
    });
    return;
  }

  const message = err instanceof Error ? err.message : "Unknown error";
  const cause =
    err instanceof Error && "cause" in err && err.cause instanceof Error
      ? err.cause.message
      : undefined;

  console.error(
    "Unhandled backend error:",
    cause ? `${message} | Cause: ${cause}` : message,
  );

  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}
