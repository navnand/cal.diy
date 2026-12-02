import { Dialog } from "@calcom/features/components/controlled-dialog";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { DialogClose, DialogContent, DialogFooter } from "@calcom/ui/components/dialog";
import { TextAreaField } from "@calcom/ui/components/form";
import { RadioAreaGroup as RadioArea } from "@calcom/ui/components/radio";
import { showToast } from "@calcom/ui/components/toast";
import type { Dispatch, SetStateAction } from "react";
import { useState } from "react";

type ChangeOwnerDialogProps = {
  isOpenDialog: boolean;
  setIsOpenDialog: Dispatch<SetStateAction<boolean>>;
  bookingUid: string;
};

/** Moves a booking on a shared page to another person on that page. */
export const ChangeOwnerDialog = ({ isOpenDialog, setIsOpenDialog, bookingUid }: ChangeOwnerDialogProps) => {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [newOwnerId, setNewOwnerId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const { data, isPending } = trpc.viewer.bookings.changeOwnerOptions.useQuery(
    { bookingUid },
    { enabled: isOpenDialog }
  );
  const changeOwner = trpc.viewer.bookings.changeOwner.useMutation({
    onSuccess: async () => {
      showToast(t("change_owner_done"), "success");
      setIsOpenDialog(false);
      await utils.viewer.bookings.invalidate();
    },
    onError: (error) => showToast(t(error.message), "error"),
  });

  const others = data?.people.filter((person) => !person.isOwner) ?? [];

  return (
    <Dialog open={isOpenDialog} onOpenChange={setIsOpenDialog}>
      <DialogContent title={t("change_owner")} description={t("change_owner_description")} enableOverflow>
        {isPending ? null : !data?.canChange || others.length === 0 ? (
          <p className="text-subtle text-sm">{t("change_owner_nobody")}</p>
        ) : (
          <div className="space-y-4">
            <RadioArea.Group
              className="flex flex-col gap-2"
              value={newOwnerId ? String(newOwnerId) : undefined}
              onValueChange={(value) => setNewOwnerId(Number(value))}>
              {others.map((person) => (
                <RadioArea.Item key={person.id} value={String(person.id)}>
                  <strong className="block">{person.name || person.email}</strong>
                  {person.name && <span className="text-subtle text-sm">{person.email}</span>}
                </RadioArea.Item>
              ))}
            </RadioArea.Group>
            <TextAreaField
              name="reason"
              label={t("change_owner_note")}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <p className="text-subtle text-sm">{t("change_owner_guests_not_told")}</p>
          </div>
        )}
        <DialogFooter>
          <DialogClose />
          <Button
            disabled={!newOwnerId}
            loading={changeOwner.isPending}
            onClick={() =>
              newOwnerId && changeOwner.mutate({ bookingUid, newOwnerId, reason: reason.trim() || null })
            }>
            {t("change_owner")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
