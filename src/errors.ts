import type { NextFunction, Request, Response } from "express";

/**============F6 : erreur métier portant le code HTTP adapté à chaque refus============*/
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function hasStatus(err: unknown): err is { status: number; message?: string } {
  return typeof err === "object" && err !== null && "status" in err && typeof err.status === "number";
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Erreurs Express (JSON mal formé -> 400)
  if (hasStatus(err) && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: err.message ?? "Requête invalide" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Erreur interne du serveur" });
}
