import { z } from 'zod';
import { authed } from './session';

const checkInSchema = z.object({
  id: z.string(),
  // Retired: only older check-ins have one.
  mood: z.number().nullable().optional(),
  energy: z.number(),
  recorded_at: z.string(),
});
const activityTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  measure: z.string(),
  default_unit: z.string(),
  builtin: z.boolean(),
  // Missing from APIs older than hiding.
  hidden: z.boolean().optional().default(false),
});
const activityLogSchema = z.object({
  id: z.string(),
  activity_type_id: z.string(),
  value: z.number(),
  unit: z.string(),
  normalised_value: z.number(),
  // -1 lowered energy, 0 no difference, 1 raised it; null for logs from before it was asked.
  energy_effect: z.number().nullable().optional(),
  recorded_at: z.string(),
});
const measureSchema = z.object({
  key: z.string(),
  label: z.string(),
  canonical_unit: z.string(),
  units: z.array(z.string()),
  min_value: z.number(),
  max_value: z.number(),
  integer: z.boolean(),
});
const averageSchema = z.number().nullable();
const insightsSchema = z.object({
  days: z.number(),
  overall: z.object({
    average: averageSchema,
    check_ins: z.number(),
    previous_average: averageSchema,
    previous_check_ins: z.number(),
  }),
  streak: z.object({ current: z.number(), best: z.number() }),
  time_of_day: z.array(z.object({ key: z.string(), label: z.string(), average: averageSchema, count: z.number() })),
  activities: z.array(
    z.object({
      activity_type_id: z.string(),
      name: z.string(),
      logs: z.number(),
      answered: z.number(),
      raised: z.number(),
      kept: z.number(),
      lowered: z.number(),
      net: z.number().nullable(),
      measured_lift: z.number().nullable(),
      lift_check_ins: z.number(),
      with_average: averageSchema,
      without_average: averageSchema,
      days_with: z.number(),
      days_without: z.number(),
    }),
  ),
  progress: z.object({ check_ins: z.number(), needed: z.number() }),
});
const widgetTokenSchema = z.object({ id: z.string(), token: z.string() });
const widgetTokenInfoSchema = z.object({
  id: z.string(),
  label: z.string(),
  created_at: z.string(),
  last_used_at: z.string().nullable(),
});

export type CheckIn = z.infer<typeof checkInSchema>;
export type ActivityType = z.infer<typeof activityTypeSchema>;
export type ActivityLog = z.infer<typeof activityLogSchema>;
export type Measure = z.infer<typeof measureSchema>;
export type Insights = z.infer<typeof insightsSchema>;
export type ActivityInsight = Insights['activities'][number];
export type WidgetTokenInfo = z.infer<typeof widgetTokenInfoSchema>;

function query(params: Record<string, string | number | undefined>) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined);
  return entries.length
    ? '?' + entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')
    : '';
}

export const tracking = {
  measures: () => authed('/measures', z.array(measureSchema)),

  checkIns: (since?: string) =>
    authed(`/check-ins${query({ since, limit: 2000 })}`, z.array(checkInSchema)),
  latestCheckIn: async () =>
    (await authed('/check-ins?limit=1', z.array(checkInSchema)))[0] ?? null,
  addCheckIn: (body: { energy: number; recorded_at?: string; client_id?: string }) =>
    authed('/check-ins', checkInSchema, { body }),
  updateCheckIn: (
    id: string,
    body: { energy?: number; recorded_at?: string },
  ) => authed(`/check-ins/${id}`, checkInSchema, { method: 'PATCH', body }),
  deleteCheckIn: (id: string) => authed(`/check-ins/${id}`, null, { method: 'DELETE' }),

  activityTypes: () => authed('/activity-types', z.array(activityTypeSchema)),
  addActivityType: (body: { name: string; measure: string; default_unit?: string }) =>
    authed('/activity-types', activityTypeSchema, { body }),
  updateActivityType: (id: string, body: { name?: string; default_unit?: string }) =>
    authed(`/activity-types/${id}`, activityTypeSchema, { method: 'PATCH', body }),
  deleteActivityType: (id: string) => authed(`/activity-types/${id}`, null, { method: 'DELETE' }),
  setActivityHidden: (id: string, hidden: boolean) =>
    authed(`/activity-types/${id}/hidden`, activityTypeSchema, { method: hidden ? 'PUT' : 'DELETE' }),

  activityLogs: (since?: string) =>
    authed(`/activity-logs${query({ since, limit: 2000 })}`, z.array(activityLogSchema)),
  addActivityLog: (body: {
    activity_type_id: string;
    value: number;
    unit?: string;
    energy_effect: -1 | 0 | 1;
    recorded_at?: string;
    client_id?: string;
  }) => authed('/activity-logs', activityLogSchema, { body }),
  updateActivityLog: (
    id: string,
    body: { value?: number; unit?: string; energy_effect?: -1 | 0 | 1; recorded_at?: string },
  ) => authed(`/activity-logs/${id}`, activityLogSchema, { method: 'PATCH', body }),
  deleteActivityLog: (id: string) => authed(`/activity-logs/${id}`, null, { method: 'DELETE' }),

  insights: (days: number) =>
    authed(
      `/insights${query({ days, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' })}`,
      insightsSchema,
    ),

  createWidgetToken: () =>
    authed('/widget-tokens', widgetTokenSchema, { method: 'POST', body: {} }),
  widgetTokens: () => authed('/widget-tokens', z.array(widgetTokenInfoSchema)),
  revokeWidgetToken: (id: string) => authed(`/widget-tokens/${id}`, null, { method: 'DELETE' }),
};
