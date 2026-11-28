/**
 * Express 4 tidak menangkap rejection dari handler async.
 * Tanpa wrapper, satu AppError (mis. validasi kuis) akan mematikan proses.
 */
export function wrap(handler) {
  return function wrappedHandler(req, res, next) {
    try {
      const result = handler(req, res, next);

      if (result && typeof result.then === 'function') {
        result.catch(next);
      }
    } catch (error) {
      next(error);
    }
  };
}