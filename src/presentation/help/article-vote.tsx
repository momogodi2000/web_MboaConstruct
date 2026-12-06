"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MutationError } from "@/presentation/access/mutation-error";
import { Button } from "@/presentation/design-system/components";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

/** "Was this article helpful?" (support_services.md §9): one vote, no account needed. */
export function ArticleVote({ slug }: { slug: string }) {
  const t = useTranslations("help.article");
  const c = useContainer();
  const [done, setDone] = useState(false);
  const vote = useApiMutation((helpful: boolean) => c.helpCenter.vote(slug, helpful), [], () => setDone(true));
  return (
    <section className="ce-card" aria-labelledby="article-vote">
      <h2 id="article-vote" style={{ fontSize: "1.1rem" }}>
        {t("helpful")}
      </h2>
      {done ? (
        <p role="status">{t("thanks")}</p>
      ) : (
        <div className="ce-row">
          <Button variant="secondary" busy={vote.isPending} onClick={() => vote.mutate(true)}>
            {t("yes")}
          </Button>
          <Button variant="secondary" busy={vote.isPending} onClick={() => vote.mutate(false)}>
            {t("no")}
          </Button>
        </div>
      )}
      <MutationError error={vote.lastError} />
    </section>
  );
}
