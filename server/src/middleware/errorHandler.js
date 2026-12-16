export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: "Route not found: " + req.method + " " + req.originalUrl,
  });
}

export function errorHandler(err, req, res, _next) {
  console.error("[API Error]", err);

  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid resource identifier format",
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || "Internal server error",
  });
}
