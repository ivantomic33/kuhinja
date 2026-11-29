import { z } from "zod";

export const paddleId = (prefix: string) => z.string().regex(new RegExp(`^${prefix}_[a-z0-9]{26}$`));

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalPriceId = z.preprocess(blankToUndefined, paddleId("pri").optional());

const paddleConfigSchema = z.object({
  PADDLE_API_KEY: z.string().trim().min(1),
  PADDLE_WEBHOOK_SECRET: z.string().trim().min(1),
  NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: z.string().trim().min(1),
  NEXT_PUBLIC_PADDLE_ENVIRONMENT: z.enum(["sandbox", "production"]),
  NEXT_PUBLIC_PADDLE_PRICE_MONTHLY: optionalPriceId,
  NEXT_PUBLIC_PADDLE_PRICE_YEARLY: optionalPriceId,
}).superRefine((config, ctx) => {
  const prefix = config.NEXT_PUBLIC_PADDLE_ENVIRONMENT === "sandbox" ? "test_" : "live_";
  if (!config.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN.startsWith(prefix)) {
    ctx.addIssue({ code: "custom", path: ["NEXT_PUBLIC_PADDLE_CLIENT_TOKEN"], message: "Wrong Paddle environment" });
  }
  const monthly = config.NEXT_PUBLIC_PADDLE_PRICE_MONTHLY;
  const yearly = config.NEXT_PUBLIC_PADDLE_PRICE_YEARLY;
  if (monthly && yearly && monthly === yearly) {
    ctx.addIssue({ code: "custom", path: ["NEXT_PUBLIC_PADDLE_PRICE_YEARLY"], message: "Price IDs must differ" });
  }
});

export function getPaddleConfig(env: Record<string, string | undefined> = process.env) {
  const parsed = paddleConfigSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid Paddle configuration: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  return parsed.data;
}
