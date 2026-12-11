import { z } from "zod";

// Shared Zod schemas. Raw shapes are exported separately because the MCP SDK
// registers tool inputs as raw shapes; the dashboard API wraps them in z.object().

const dateString = z
  .string()
  .trim()
  .refine((s) => !Number.isNaN(Date.parse(s)), "Must be a valid date (YYYY-MM-DD or ISO 8601)");

const money = z.coerce.number().min(0).max(100_000_000);

export const deliverableSchema = z.object({
  title: z.string().trim().min(1).max(200).describe("Short deliverable name"),
  description: z.string().trim().max(5000).default("").describe("What is included / acceptance criteria"),
  hours: z.coerce.number().positive().max(100_000).describe("Estimated hours, e.g. 24 or 12.5"),
  rate: money.describe("Hourly rate in USD, e.g. 175"),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(1).max(200).describe("Payment milestone name, e.g. 'Deposit on signature'"),
  dueDate: dateString.nullable().optional().describe("Due date (YYYY-MM-DD)"),
  amount: money.optional().describe("Fixed USD amount for this milestone"),
  percent: z.coerce
    .number()
    .min(0)
    .max(100)
    .optional()
    .describe("Percent of grand total (used when amount is omitted)"),
});

export const proposalFieldsShape = {
  clientName: z.string().trim().min(1).max(200).describe("Client company or person name"),
  clientEmail: z.email().max(320).describe("Client contact email"),
  projectTitle: z.string().trim().min(1).max(200).describe("Proposal / project title"),
  executiveSummary: z
    .string()
    .trim()
    .min(1)
    .max(20_000)
    .describe("Executive summary: problem, approach, outcomes (plain text, paragraphs allowed)"),
  paymentTerms: z
    .string()
    .trim()
    .max(5000)
    .default("Net 15. Invoices issued per milestone.")
    .describe("Payment terms text"),
  validUntil: dateString.nullable().optional().describe("Offer expiry date (YYYY-MM-DD)"),
  taxRate: z.coerce.number().min(0).max(100).default(0).describe("Tax rate in percent, e.g. 8.25"),
  discountAmount: money.default(0).describe("Flat USD discount applied before tax"),
  deliverables: z.array(deliverableSchema).min(1).max(50).describe("Line items: hours × rate"),
  milestones: z
    .array(milestoneSchema)
    .max(20)
    .optional()
    .describe("Payment schedule. Give amount or percent per milestone. Defaults to 50% on signature / 50% on delivery."),
};

export const createProposalSchema = z.object(proposalFieldsShape);
export type CreateProposalInput = z.infer<typeof createProposalSchema>;

export const updateProposalShape = {
  clientName: proposalFieldsShape.clientName.optional(),
  clientEmail: proposalFieldsShape.clientEmail.optional(),
  projectTitle: proposalFieldsShape.projectTitle.optional(),
  executiveSummary: proposalFieldsShape.executiveSummary.optional(),
  paymentTerms: z.string().trim().max(5000).optional().describe("Payment terms text"),
  validUntil: proposalFieldsShape.validUntil,
  taxRate: z.coerce.number().min(0).max(100).optional().describe("Tax rate in percent"),
  discountAmount: money.optional().describe("Flat USD discount applied before tax"),
  deliverables: z
    .array(deliverableSchema)
    .min(1)
    .max(50)
    .optional()
    .describe("If provided, REPLACES all line items"),
  milestones: z
    .array(milestoneSchema)
    .max(20)
    .optional()
    .describe("If provided, REPLACES the payment schedule. If omitted while pricing changes, existing milestones are rescaled proportionally."),
  status: z
    .enum(["DRAFT", "SENT"])
    .optional()
    .describe("Set to SENT to publish to the client (resolves open revision requests)"),
};

export const updateProposalSchema = z.object(updateProposalShape);
export type UpdateProposalInput = z.infer<typeof updateProposalSchema>;

export const signSchema = z.object({
  signerName: z.string().trim().min(2).max(200),
  signerTitle: z.string().trim().min(1).max(200),
  consent: z.literal(true, { error: "You must agree to sign electronically" }),
});

export const revisionSchema = z.object({
  authorName: z.string().trim().max(200).optional(),
  note: z.string().trim().min(5, "Please describe the changes you need").max(5000),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(200),
});
