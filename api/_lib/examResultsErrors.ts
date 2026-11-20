export class ExamResultsRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 403 | 404 | 409 | 502 | 503,
  ) {
    super(message);
    this.name = 'ExamResultsRequestError';
  }
}
