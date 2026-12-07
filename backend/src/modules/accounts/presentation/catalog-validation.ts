import { z } from "zod";

const schoolCode = z.string().trim().min(1).max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  .transform(value => value.toUpperCase());
const schoolName = z.string().trim().refine(value => Array.from(value).length >= 1 && Array.from(value).length <= 200);

export const createSchoolSchema = z.strictObject({
  code: schoolCode,
  name: schoolName,
});

export const updateSchoolSchema = z.strictObject({
  code: schoolCode.optional(),
  name: schoolName.optional(),
}).refine(value => value.code !== undefined || value.name !== undefined);

export const schoolIdSchema = z.string().uuid().transform(value => value.toLowerCase());

export type SchoolInput = z.output<typeof createSchoolSchema>;
export type SchoolUpdate = z.output<typeof updateSchoolSchema>;
