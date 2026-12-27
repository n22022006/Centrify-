import rateLimit from 'express-rate-limit';

/**
 * Public verification rate limiter: 20 requests / minute / IP.
 * Protects against brute-force enumeration of verification codes.
 */
export const verifyRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: {
    status: 'RATE_LIMITED',
    error: 'Too many verification requests from this IP address. Please wait a minute and try again.',
    retry_after_seconds: 60,
  },
  handler: (req, res, _next, options) => {
    const resetTime = req.rateLimit?.resetTime;
    const retryAfter = resetTime
      ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
      : 60;
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({
      ...options.message,
      retry_after_seconds: retryAfter,
    });
  },
});

/**
 * Slightly broader limiter for login and AI studio endpoints.
 */
export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please try again shortly.',
  },
});
