import { z } from "zod";

export const createMonitorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80),
    url: z.string().trim().min(1, "Target URL is required"),
    method: z.enum(["GET", "HEAD", "POST"]).default("GET"),
    expectedStatus: z.coerce.number().int().min(100).max(599).default(200),
    maxLatencyMs: z.coerce.number().int().min(50).max(10000).default(800),
    intervalSeconds: z.coerce.number().int().min(15).max(3600).default(60),
    checkMode: z.enum(["http", "api_key", "db_tcp"]).default("http"),
    sourceLabel: z.string().trim().max(160).nullable().optional().default(null),
    authType: z.enum(["none", "bearer", "header", "query"]).default("none"),
    headerName: z.string().trim().max(80).nullable().optional().default(null),
    credential: z.string().trim().min(1).max(4096).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    try {
      const parsed = new URL(data.url);
      if (data.checkMode === "db_tcp") {
        const validTcpProtocols = [
          "tcp:",
          "postgres:",
          "postgresql:",
          "mysql:",
          "mongodb:",
          "mongodb+srv:",
          "redis:",
          "rediss:",
        ];
        if (!validTcpProtocols.includes(parsed.protocol)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["url"],
            message: "Must be a valid tcp:// or database URI for db_tcp mode",
          });
        }
      } else if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["url"],
          message: "Must be a valid http:// or https:// URL",
        });
      }
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message:
          data.checkMode === "db_tcp"
            ? "Must be a valid tcp://host:port or database URI"
            : "Must be a valid http:// or https:// URL",
      });
    }
  });

export const createEndpointSchema = createMonitorSchema;

export const batchCreateMonitorSchema = z.union([
  z.array(createMonitorSchema).min(1, "At least one monitor is required").max(25),
  z.object({
    monitors: z
      .array(createMonitorSchema)
      .min(1, "At least one monitor is required")
      .max(25),
  }),
  z.object({
    endpoints: z
      .array(createMonitorSchema)
      .min(1, "At least one endpoint is required")
      .max(25),
  }),
]);

export const inspectTargetSchema = z.object({
  rawInput: z.string().trim().min(1, "Target input is required").max(20000),
  customUrl: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === "http:" || u.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "customUrl must be a valid http:// or https:// URL" }
    ),
  authType: z.enum(["none", "bearer", "header", "query"]).optional(),
  headerName: z.string().trim().max(80).optional(),
});

export const validateBody = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    });
  }

  req.body = parsed.data;
  return next();
};
