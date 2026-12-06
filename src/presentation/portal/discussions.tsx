"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canPost } from "@/domain/collaboration/rules";
import { type Discussion } from "@/domain/collaboration/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Project discussions with internal and external participants (M7-02). */
export function PortalDiscussions() {
  const t = useTranslations("portal.discussions");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["portal", w.orgId, "discussions"];
  const paged = usePaged(key, (p) => c.collaboration.discussions(p));
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState({ project: w.ctx.projects[0]?.id ?? "", title: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const canWrite = w.can("M7-02", true);
  const create = useApiMutation(() => c.collaboration.createDiscussion(form.project, form.title), [key], () => {
    setNotice(t("created", { title: form.title.trim() }));
    setForm({ ...form, title: "" });
  });
  const fields = useFieldErrors(create.lastError);
  const open = paged.query.data?.items.find((d) => d.id === openId) ?? null;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(d) => d.id}
        empty={t("none")}
        columns={[
          { key: "title", header: t("subject"), cell: (d) => d.title },
          { key: "project", header: t("project"), cell: (d) => w.ctx.projects.find((p) => p.id === d.projectId)?.name ?? "—" },
          { key: "count", header: t("messages"), numeric: true, cell: (d) => d.commentCount },
          { key: "state", header: t("state"), cell: (d) => <Badge tone={d.isClosed ? "neutral" : "info"}>{d.isClosed ? t("closed") : t("open")}</Badge> },
          { key: "updated", header: t("updated"), cell: (d) => formatDateTime(d.updatedAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (d) => (
              <Button size="small" variant="secondary" aria-pressed={openId === d.id} onClick={() => setOpenId(d.id)} aria-label={t("openFor", { title: d.title })}>
                {t("openAction")}
              </Button>
            ),
          },
        ]}
      />
      {open && <Thread discussion={open} />}
      {canWrite && (
        <Card title={t("new")} style={{ marginTop: 16 }}>
          <form
            className="ce-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(null);
              create.mutate(undefined);
            }}
          >
            <SelectField label={t("project")} value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} options={w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))} error={fields.project} />
            <TextField label={t("subject")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={fields.title} required />
            <MutationError error={create.lastError} inlineFields={["project", "title"]} orgId={w.orgId} />
            <Button type="submit" busy={create.isPending}>
              {t("create")}
            </Button>
          </form>
        </Card>
      )}
    </>
  );
}

function Thread({ discussion }: { discussion: Discussion }) {
  const t = useTranslations("portal.discussions");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["portal", w.orgId, "comments", discussion.id];
  const comments = useApiQuery(key, () => c.collaboration.comments(discussion.id, 1));
  const [text, setText] = useState("");
  const post = useApiMutation(() => c.collaboration.postComment(discussion.id, text), [key, ["portal", w.orgId, "discussions"]], () => setText(""));
  const close = useApiMutation(() => c.collaboration.closeDiscussion(discussion), [["portal", w.orgId, "discussions"]]);
  const fields = useFieldErrors(post.lastError);
  const me = w.ctx.user.id;
  const canClose = !discussion.isClosed && w.can("M7-02", true) && (discussion.createdBy === me || w.role === "CP");
  return (
    <Card
      title={discussion.title}
      style={{ marginTop: 16 }}
      actions={
        canClose ? (
          <Button size="small" variant="secondary" busy={close.isPending} onClick={() => close.mutate(undefined)}>
            {t("close")}
          </Button>
        ) : undefined
      }
    >
      <AsyncContent query={comments} orgId={w.orgId}>
        {(p) =>
          p.items.length === 0 ? (
            <p className="ce-muted">{t("empty")}</p>
          ) : (
            <ol aria-label={t("thread")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
              {p.items.map((m) => (
                <li key={m.id} className="ce-card" style={{ padding: 12 }}>
                  <p className="ce-small ce-muted" style={{ margin: 0 }}>
                    {/* Contract gap: comments carry only the author id, not a display name. */}
                    {m.authorId === me ? t("you") : t("participant")} · {formatDateTime(m.createdAt, locale)}
                  </p>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{m.isDeleted ? t("deleted") : m.content}</p>
                </li>
              ))}
            </ol>
          )
        }
      </AsyncContent>
      <MutationError error={close.lastError} orgId={w.orgId} />
      {discussion.isClosed ? (
        <p className="ce-muted">{t("closedNote")}</p>
      ) : (
        w.can("M7-02", true) &&
        canPost(discussion) && (
          <form
            className="ce-form"
            style={{ marginTop: 12 }}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              post.mutate(undefined);
            }}
          >
            <TextAreaField label={t("reply")} rows={3} value={text} onChange={(e) => setText(e.target.value)} error={fields.content} />
            <MutationError error={post.lastError} inlineFields={["content"]} orgId={w.orgId} />
            <Button type="submit" busy={post.isPending}>
              {t("send")}
            </Button>
          </form>
        )
      )}
    </Card>
  );
}
