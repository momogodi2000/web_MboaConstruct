import { type FieldError } from "../shared/errors";
import { type Discussion, type ProjectDocument, type Stamp } from "./types";

export const STAMPS: readonly Stamp[] = ["APPROVED", "IN_REVISION", "REJECTED"];

/** A stamp is a review decision: only documents under review can receive one. */
export const canStamp = (d: ProjectDocument): boolean => d.status === "REVIEW";

export const canPost = (d: Discussion): boolean => !d.isClosed;

export function validateDiscussion(projectId: string, title: string): FieldError[] {
  const errors: FieldError[] = [];
  if (!projectId) errors.push({ field: "project", code: "REQUIRED", message: "required" });
  if (!title.trim()) errors.push({ field: "title", code: "REQUIRED", message: "required" });
  else if (title.trim().length > 255) errors.push({ field: "title", code: "TOO_LONG", message: "too_long" });
  return errors;
}

export function validateComment(content: string): FieldError[] {
  if (!content.trim()) return [{ field: "content", code: "REQUIRED", message: "required" }];
  if (content.length > 10_000) return [{ field: "content", code: "TOO_LONG", message: "too_long" }];
  return [];
}
