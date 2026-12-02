import type { FormValues, Host } from "@calcom/features/eventtypes/lib/types";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { SchedulingType } from "@calcom/prisma/enums";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { Select, TextField } from "@calcom/ui/components/form";
import { ImageUploader } from "@calcom/ui/components/image-uploader";
import { Avatar } from "@calcom/ui/components/avatar";
import { getPageInitials } from "@calcom/features/eventtypes/lib/pageProfile";
import { RadioAreaGroup as RadioArea } from "@calcom/ui/components/radio";
import { useFormContext } from "react-hook-form";

type Person = { id: number; name: string | null; email: string; locked: boolean };

/** People on a personal event: who it is shared with, and whether anyone or everyone must be free. */
const EventPeopleTab = ({ ownerId }: { ownerId: number | null }) => {
  const { t } = useLocale();
  const form = useFormContext<FormValues>();
  const hosts = form.watch("hosts") ?? [];
  const schedulingType = form.watch("schedulingType");
  const metadata = form.watch("metadata");
  const pageProfile = metadata?.pageProfile ?? {};
  const { data, error, isPending } = trpc.viewer.admin.listPaginated.useQuery({ limit: 100 });

  if (error) {
    return <p className="text-subtle text-sm">{t("shared_page_admins_only")}</p>;
  }
  if (isPending) return null;

  const people: Person[] = data.rows.filter((user) => !user.locked);
  const byId = new Map(people.map((person) => [person.id, person]));
  const onPage = hosts.map((host) => host.userId);
  // The owner is on the page while it has nobody else, so they are only offered once removed.
  const notOnPage = people.filter(
    (person) => !onPage.includes(person.id) && !(onPage.length === 0 && person.id === ownerId)
  );

  const setPeople = (userIds: number[], nextType: SchedulingType | null) => {
    const fixed = nextType === SchedulingType.COLLECTIVE;
    const nextHosts: Host[] = userIds.map((userId) => ({
      userId,
      isFixed: fixed,
      priority: 2,
      weight: 100,
      groupId: null,
    }));
    form.setValue("hosts", nextHosts, { shouldDirty: true });
    form.setValue("schedulingType", userIds.length ? nextType : null, { shouldDirty: true });
  };

  const setPageProfile = (next: { name?: string; logo?: string }) => {
    form.setValue(
      "metadata",
      { ...metadata, pageProfile: { ...pageProfile, ...next } },
      { shouldDirty: true }
    );
  };

  const add = (userId: number) => {
    const start = onPage.length ? onPage : ownerId && ownerId !== userId ? [ownerId] : [];
    setPeople([...start, userId], schedulingType ?? SchedulingType.ROUND_ROBIN);
  };
  const remove = (userId: number) => {
    const rest = onPage.filter((id) => id !== userId);
    setPeople(rest.length > 1 ? rest : [], schedulingType ?? null);
  };

  return (
    <div className="space-y-6">
      <div className="border-subtle rounded-lg border p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("shared_page_people")}</h2>
        <p className="text-subtle mt-1 text-sm">{t("shared_page_people_description")}</p>
        <ul className="divide-subtle border-subtle mt-4 divide-y rounded-md border">
          {onPage.length === 0 && <li className="text-subtle p-3 text-sm">{t("shared_page_only_you")}</li>}
          {onPage.map((userId) => {
            const person = byId.get(userId);
            return (
              <li key={userId} className="flex items-center justify-between gap-3 p-3">
                <span className="text-default text-sm">
                  <span className="font-medium">{person?.name || person?.email || userId}</span>
                  {person?.name && <span className="text-subtle"> · {person.email}</span>}
                </span>
                <Button color="minimal" size="sm" onClick={() => remove(userId)}>
                  {t("remove")}
                </Button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 max-w-sm">
          <Select
            aria-label={t("shared_page_add_person")}
            placeholder={t("shared_page_add_person")}
            value={null}
            options={notOnPage.map((person) => ({
              value: person.id,
              label: person.name ? `${person.name} (${person.email})` : person.email,
            }))}
            onChange={(option) => option && add(option.value)}
          />
        </div>
      </div>

      {onPage.length > 0 && (
        <div className="border-subtle rounded-lg border p-6">
          <h2 className="text-emphasis mb-4 text-base font-semibold">{t("shared_page_show_time_when")}</h2>
          <RadioArea.Group
            className="flex flex-col gap-3"
            value={schedulingType ?? SchedulingType.ROUND_ROBIN}
            onValueChange={(value) => setPeople(onPage, value as SchedulingType)}>
            <RadioArea.Item value={SchedulingType.ROUND_ROBIN}>
              <strong className="mb-1 block">{t("shared_page_anyone_free")}</strong>
              <p className="text-subtle text-sm">{t("shared_page_anyone_free_description")}</p>
            </RadioArea.Item>
            <RadioArea.Item value={SchedulingType.COLLECTIVE}>
              <strong className="mb-1 block">{t("shared_page_everyone_free")}</strong>
              <p className="text-subtle text-sm">{t("shared_page_everyone_free_description")}</p>
            </RadioArea.Item>
          </RadioArea.Group>
        </div>
      )}

      <div className="border-subtle space-y-4 rounded-lg border p-6">
        <div>
          <h2 className="text-emphasis text-base font-semibold">{t("page_profile_title")}</h2>
          <p className="text-subtle mt-1 text-sm">{t("page_profile_description")}</p>
        </div>
        <div className="max-w-sm">
          <TextField
            id="page-profile-name"
            name="pageProfileName"
            label={t("page_profile_name")}
            value={pageProfile.name ?? ""}
            maxLength={80}
            onChange={(event) => setPageProfile({ name: event.target.value })}
          />
        </div>
        <div>
          <p className="text-emphasis mb-2 text-sm font-medium">{t("page_profile_logo")}</p>
          <div className="flex items-center gap-3">
            <Avatar
              size="mdLg"
              shape="square"
              imageSrc={pageProfile.logo || null}
              alt={pageProfile.name || t("page_profile_logo")}
              fallback={
                <span className="text-emphasis text-sm font-semibold">
                  {getPageInitials(pageProfile.name ?? "")}
                </span>
              }
            />
            <ImageUploader
              target="logo"
              id="page-logo-upload"
              buttonMsg={t("page_profile_upload_logo")}
              handleAvatarChange={(logo) => setPageProfile({ logo })}
              imageSrc={pageProfile.logo || undefined}
            />
            {pageProfile.logo && (
              <Button color="minimal" size="sm" onClick={() => setPageProfile({ logo: "" })}>
                {t("remove")}
              </Button>
            )}
          </div>
          <p className="text-subtle mt-2 text-sm">{t("page_profile_logo_hint")}</p>
        </div>
      </div>
    </div>
  );
};

export default EventPeopleTab;
