function rejectCrossOriginMutation(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (!req.headers.cookie) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const allowed = [
    process.env.CLIENT_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ].filter(Boolean);
  if (!allowed.includes(origin) && !/^https:\/\/.*\.vercel\.app$/.test(origin)) {
    return res.status(403).json({ message: 'Cross-origin mutation rejected.', code: 'CSRF_ORIGIN_REJECTED' });
  }
  next();
}

module.exports = { rejectCrossOriginMutation };
