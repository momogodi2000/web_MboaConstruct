import { type Page, type PageQuery } from "../shared/page";
import { type Discussion, type DiscussionComment, type ProjectDocument, type Stamp } from "./types";

export interface CollaborationRepository {
  documents(query: PageQuery): Promise<Page<ProjectDocument>>;
  stampDocument(id: string, stamp: Stamp): Promise<ProjectDocument>;
  discussions(query: PageQuery): Promise<Page<Discussion>>;
  createDiscussion(projectId: string, title: string): Promise<void>;
  closeDiscussion(d: Discussion): Promise<Discussion>;
  comments(discussionId: string, query: PageQuery): Promise<Page<DiscussionComment>>;
  postComment(discussionId: string, content: string): Promise<void>;
}
