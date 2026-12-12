import AppError from '../utils/AppError.js';

export function formatZodIssues(issues) {
  return issues.map((issue) => {
    const [location, ...rest] = issue.path;
    const field = rest.length > 0 ? rest.join('.') : location || 'root';
    return {
      location: ['body', 'query', 'params'].includes(location)
        ? location
        : 'body',
      field,
      message: issue.message,
    };
  });
}

export default function validate(schema) {
  return function validationMiddleware(req, _res, next) {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!result.success) {
      const details = formatZodIssues(result.error.issues);
      return next(
        new AppError('Validation failed', 422, 'VALIDATION_ERROR', details),
      );
    }

    if (result.data.body !== undefined) {
      req.body = result.data.body;
    }
    if (result.data.query !== undefined) {
      req.query = result.data.query;
    }
    if (result.data.params !== undefined) {
      req.params = result.data.params;
    }

    return next();
  };
}
