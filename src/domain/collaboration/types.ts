/** Shared project documents and discussions (WE §6.3, M5/M7) for internal and external users. */

export type DocumentStatus = "DRAFT" | "REVIEW" | "APPROVED" | "SUPERSEDED" | "ARCHIVED";
export type Stamp = "APPROVED" | "REJECTED" | "IN_REVISION";

export interface ProjectDocument {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly number: string;
  readonly revision: string;
  readonly status: DocumentStatus;
  readonly stamp: Stamp | null;
  readonly stampedAt: string | null;
  readonly isConfidential: boolean;
  readonly categoryName: string;
  readonly folderName: string;
  readonly projectId: string | null;
  /** File name and size of the current version, when the API exposes them (untyped in the contract). */
  readonly fileName: string;
  readonly sizeBytes: number | null;
  readonly updatedAt: string;
}

export interface Discussion {
  readonly id: string;
  readonly title: string;
  readonly projectId: string;
  readonly entityType: string;
  readonly isClosed: boolean;
  readonly commentCount: number;
  readonly createdBy: string | null;
  readonly updatedAt: string;
}

export interface DiscussionComment {
  readonly id: string;
  readonly discussionId: string;
  readonly authorId: string;
  readonly content: string;
  readonly isEdited: boolean;
  readonly isDeleted: boolean;
  readonly parentId: string | null;
  readonly createdAt: string;
}
