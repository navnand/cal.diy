import { useLocale } from "@calcom/lib/hooks/useLocale";
import type { RouterOutputs } from "@calcom/trpc/react";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { EmptyScreen } from "@calcom/ui/components/empty-screen";
import { showToast } from "@calcom/ui/components/toast";

type SharedPage = RouterOutputs["viewer"]["eventTypes"]["sharedWithMe"][number];

/** Other people's pages that the signed-in person is on, and combined pages an admin can edit. */
export const SharedWithMeList = ({ pages }: { pages: SharedPage[] }) => {
  const { t } = useLocale();

  if (!pages.length) {
    return <EmptyScreen Icon="users" headline={t("shared_with_me_none")} description="" />;
  }

  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url);
    showToast(t("link_copied"), "success");
  };

  return (
    <div className="space-y-4">
      <p className="text-subtle text-sm">
        {t("shared_with_me_description")}{" "}
        <a className="underline" href="/availability">
          {t("shared_with_me_your_hours")}
        </a>
      </p>
      <ul className="divide-subtle border-subtle divide-y rounded-md border">
        {pages.map((page) => (
          <li key={page.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-emphasis font-semibold">{page.title}</span>
                <Badge variant="gray">{t("multiple_duration_mins", { count: page.length })}</Badge>
                <Badge variant="gray">
                  {page.anyoneFree ? t("shared_page_anyone_free") : t("shared_page_everyone_free")}
                </Badge>
                {page.hidden && <Badge variant="gray">{t("hidden")}</Badge>}
              </div>
              {page.ownerName && (
                <p className="text-subtle text-sm">{t("shared_with_me_owner", { name: page.ownerName })}</p>
              )}
              <p className="text-subtle text-sm">
                {t("shared_with_me_people")}{" "}
                {page.people.map((person) => (person.isYou ? t("you") : person.name)).join(", ")}
              </p>
              {page.url && <p className="text-subtle break-all text-sm">{page.url}</p>}
            </div>
            {(page.url || page.canEdit) && (
              <div className="flex gap-2">
                {page.canEdit && (
                  <Button color="primary" size="sm" href={`/event-types/${page.id}?tabName=people`}>
                    {t("edit")}
                  </Button>
                )}
                {page.url && (
                  <>
                    <Button color="secondary" size="sm" onClick={() => page.url && copy(page.url)}>
                      {t("copy_link")}
                    </Button>
                    <Button color="minimal" size="sm" href={page.url} target="_blank">
                      {t("preview")}
                    </Button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
