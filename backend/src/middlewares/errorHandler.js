export default function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = err.status || 500;
  let message = err.message;
  if (err.code === 11000) {
    status = 409;
    message = 'Login or email already exists';
  } else if (err.name === 'ValidationError' || err.name === 'CastError') {
    status = 400;
    message = 'Invalid input';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON';
  }
  if (status >= 500) {
    console.error(`${err.name}: ${err.code || 'request failed'}`);
    if (status === 500) message = 'Internal server error';
  }

  res.status(status).json({ status: 'error', error_code: status, message });
}
