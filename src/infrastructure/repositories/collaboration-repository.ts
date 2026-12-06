import { type CollaborationRepository } from "@/domain/collaboration/ports";
import { type Discussion, type DiscussionComment, type DocumentStatus, type ProjectDocument, type Stamp } from "@/domain/collaboration/types";
import { type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { num, numOrNull, obj, str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

const STAMPS = new Set(["APPROVED", "REJECTED", "IN_REVISION"]);

export const toDocument = (d: S["Document"]): ProjectDocument => {
  const v = obj(d.current_version);
  return {
    id: d.id,
    title: d.title,
    description: str(d.description),
    number: str(d.document_number),
    revision: str(d.revision),
    status: (d.status ?? "DRAFT") as DocumentStatus,
    stamp: STAMPS.has(str(d.stamp)) ? (d.stamp as Stamp) : null,
    stampedAt: strOrNull(d.stamped_at),
    isConfidential: d.is_confidential ?? false,
    categoryName: str(d.category_details?.name),
    folderName: str(d.folder_details?.name),
    projectId: strOrNull(d.project),
    // Contract gap: current_version is an untyped object; file_name/file_size are read defensively.
    fileName: str(v.file_name ?? v.original_filename),
    sizeBytes: numOrNull(v.file_size ?? v.size_bytes),
    updatedAt: d.updated_at,
  };
};

export const toDiscussion = (d: S["Discussion"]): Discussion => ({
  id: d.id,
  title: d.title,
  projectId: d.project,
  entityType: str(d.entity_type),
  isClosed: d.is_closed ?? false,
  commentCount: num(d.comment_count),
  createdBy: strOrNull(d.created_by),
  updatedAt: d.updated_at,
});

export const toComment = (c: S["Comment"]): DiscussionComment => ({
  id: c.id,
  discussionId: c.discussion,
  authorId: c.author,
  content: c.content,
  isEdited: c.is_edited ?? false,
  isDeleted: c.is_deleted ?? false,
  parentId: strOrNull(c.parent),
  createdAt: c.created_at,
});

const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });

export class HttpCollaborationRepository implements CollaborationRepository {
  constructor(private readonly api: ApiClient) {}

  async documents(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/documents/", { params: { query: list(q) } })), toDocument);
  }

  async stampDocument(id: string, stamp: Stamp) {
    // Contract gap: the stamp action is described with the full DocumentRequest body; the backend reads only "stamp".
    return toDocument(await call(this.api.POST("/api/v1/documents/{id}/stamp/", { params: { path: { id } }, body: { stamp } as never })));
  }

  async discussions(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/discussions/", { params: { query: list(q) } })), toDiscussion);
  }

  async createDiscussion(projectId: string, title: string) {
    await call(this.api.POST("/api/v1/discussions/", { body: { project: projectId, title } }));
  }

  async closeDiscussion(d: Discussion) {
    // Contract gap: close is described with a full DiscussionRequest body; the backend ignores it.
    return toDiscussion(await call(this.api.POST("/api/v1/discussions/{id}/close/", { params: { path: { id: d.id } }, body: {} as never })));
  }

  async comments(discussionId: string, q: PageQuery) {
    // Contract gap: the "discussion" filter is read by the backend but not declared in openapi.yml.
    const query = { page: q.page, page_size: q.pageSize, ordering: "created_at", discussion: discussionId } as never;
    return toPage(await call(this.api.GET("/api/v1/comments/", { params: { query } })), toComment);
  }

  async postComment(discussionId: string, content: string) {
    // Contract gap: CommentCreateRequest omits "discussion", which the backend requires.
    await call(this.api.POST("/api/v1/comments/", { body: { content, discussion: discussionId } as never }));
  }
}
