import { z } from "zod";
import type { Incident } from "@/lib/types";
import { MODES } from "./schema";
import type { AIRequestBody } from "./types";

// Validarea cererii către /api/ai/incident. Tot ce vine din browser e verificat aici, pe server.
// Câmpurile necunoscute sunt ignorate; textele lungi sunt tăiate, cum făcea și varianta veche.

export const AI_INCIDENT_MAX_BYTES = 1_000_000;
const TEXT_LIMIT = 1000;

const Id = z.string().trim().min(1).max(64);
const IdList = z.array(Id).max(100);
const Text = z
  .string()
  .max(TEXT_LIMIT * 4)
  .transform((value) => value.slice(0, TEXT_LIMIT));

// Doar în modul demo (fără Supabase pe server) lista vine din browser; câmpurile de bază sunt verificate.
const DemoIncident = z.looseObject({
  id: Id,
  description: z.string().max(TEXT_LIMIT),
  zoneId: Id,
  status: z.enum(["raportat", "analizat", "aprobat", "in_lucru", "rezolvat"]),
  history: z.array(z.looseObject({ at: z.string().max(40), status: z.string().max(20) })).max(50),
});

export const AIRequestSchema = z
  .object({
    mode: z.enum(MODES),
    incident_id: Id,
    ping_wave: z.number().int().min(1).max(10).default(1),
    already_pinged_ids: IdList.default([]),
    declined_or_unavailable_ids: IdList.default([]),
    reinforcements_requested: z.boolean().default(false),
    field_update_context: Text.nullish().transform((value) => value ?? null),
    manager_custom_solution: Text.nullish().transform((value) => value ?? null),
    incidents: z.array(DemoIncident).max(300).optional(),
  })
  .refine((body) => body.mode !== "MANAGER_OVERRIDE" || !!body.manager_custom_solution?.trim(), {
    message: "Pentru MANAGER_OVERRIDE e nevoie de soluția managerului.",
    path: ["manager_custom_solution"],
  });

/** Cererea validată sau motivul respingerii (fără detalii tehnice). */
export function parseRequest(value: unknown): AIRequestBody | string {
  const parsed = AIRequestSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "manager_custom_solution" && issue.code === "custom") return issue.message;
    if (issue?.path[0] === "mode") return "Mod AI necunoscut.";
    if (issue?.path[0] === "incident_id") return "Lipsește incident_id.";
    return `Cerere invalidă: ${issue?.path.join(".") || "format"}.`;
  }
  const { incidents, ...body } = parsed.data;
  return { ...body, incidents: incidents as Incident[] | undefined };
}
