import { type CollaborationRepository } from "@/domain/collaboration/ports";
import { STAMPS, validateComment, validateDiscussion } from "@/domain/collaboration/rules";
import { type Discussion, type Stamp } from "@/domain/collaboration/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function collaborationUseCases(repo: CollaborationRepository) {
  return {
    documents: (page: number, search = "") => repo.documents({ page, pageSize: PAGE, search: search.trim() || undefined }),
    async stampDocument(id: string, stamp: Stamp) {
      if (!STAMPS.includes(stamp)) invalid([{ field: "stamp", code: "INVALID", message: "required" }]);
      return repo.stampDocument(id, stamp);
    },
    discussions: (page: number, search = "") => repo.discussions({ page, pageSize: PAGE, search: search.trim() || undefined }),
    async createDiscussion(projectId: string, title: string) {
      const errors = validateDiscussion(projectId, title);
      if (errors.length) invalid(errors);
      return repo.createDiscussion(projectId, title.trim());
    },
    closeDiscussion: (d: Discussion) => repo.closeDiscussion(d),
    comments: (discussionId: string, page: number) => repo.comments(discussionId, { page, pageSize: 50 }),
    async postComment(discussionId: string, content: string) {
      const errors = validateComment(content);
      if (errors.length) invalid(errors);
      return repo.postComment(discussionId, content.trim());
    },
  };
}

export type CollaborationUseCases = ReturnType<typeof collaborationUseCases>;
