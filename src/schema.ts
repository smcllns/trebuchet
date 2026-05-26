import { z } from "zod";

export const SourceSchema = z.object({
  agent_name: z.string().min(1),
  cwd: z.string().min(1),
  session_id: z.string().min(1).optional(),
});

export const TradeoffSchema = z.object({
  label: z.string().min(1),
  tone: z.enum(["green", "amber", "red"]),
  text: z.string().min(1),
});

export const OptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1).optional(),
  tradeoffs: z.array(TradeoffSchema).optional(),
});

export const DecisionRequestInputSchema = z.object({
  title: z.string().min(1),
  thread_id: z.string().min(1).optional(),
  source: SourceSchema,
  context: z.string().min(1),
  options: z.array(OptionSchema).min(2).max(4),
  recommendation: z.object({
    option_id: z.string().min(1),
    reason: z.string().min(1),
  }),
  comment_prompt: z.string().min(1).optional(),
}).superRefine((request, ctx) => {
  const ids = new Set<string>();
  for (const option of request.options) {
    if (ids.has(option.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Duplicate option id: ${option.id}`,
        path: ["options"],
      });
    }
    ids.add(option.id);
  }

  if (!ids.has(request.recommendation.option_id)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "recommendation.option_id must match one of options[].id",
      path: ["recommendation", "option_id"],
    });
  }
});

export const AnsweredResponseSchema = z.object({
  request_id: z.string().min(1),
  thread_id: z.string().min(1),
  status: z.literal("answered"),
  choice: z.string().min(1),
  comment: z.string(),
  source: z.enum(["ipad", "terminal"]),
  resolved_at: z.string().min(1),
});

export const NeedsMoreInfoResponseSchema = z.object({
  request_id: z.string().min(1),
  thread_id: z.string().min(1),
  status: z.literal("needs_more_info"),
  comment: z.string().min(1),
  source: z.enum(["ipad", "terminal"]),
  resolved_at: z.string().min(1),
});

export const ResponseSchema = z.discriminatedUnion("status", [
  AnsweredResponseSchema,
  NeedsMoreInfoResponseSchema,
]);

export const PendingAnswerSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("answered"),
    choice: z.string().min(1),
    comment: z.string(),
    source: z.enum(["ipad", "terminal"]),
  }),
  z.object({
    status: z.literal("needs_more_info"),
    comment: z.string().min(1),
    source: z.enum(["ipad", "terminal"]),
  }),
]);

export type DecisionRequestInput = z.infer<typeof DecisionRequestInputSchema>;
export type DecisionResponse = z.infer<typeof ResponseSchema>;
export type PendingAnswer = z.infer<typeof PendingAnswerSchema>;

export type RequestStatus = "pending" | "answered" | "needs_more_info" | "cancelled";

export type RequestRecord = DecisionRequestInput & {
  request_id: string;
  thread_id: string;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
  response?: DecisionResponse;
};

export function parseDecisionRequestInput(value: unknown): DecisionRequestInput {
  return DecisionRequestInputSchema.parse(value);
}

export function parsePendingAnswer(value: unknown): PendingAnswer {
  return PendingAnswerSchema.parse(value);
}

export function parseResponse(value: unknown): DecisionResponse {
  return ResponseSchema.parse(value);
}
