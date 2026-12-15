/** An error whose message is end-user copy (Spanish) and safe to show as is. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

export function userMessage(error: unknown, fallback = 'Algo salió mal. Probá de nuevo en unos minutos.'): string {
  return error instanceof UserError ? error.message : fallback;
}
