export class AppError extends Error {
  constructor(message, status = 400, code = 'bad_request') {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function assert(condition, message, status = 400, code = 'bad_request') {
  if (!condition) {
    throw new AppError(message, status, code);
  }
}