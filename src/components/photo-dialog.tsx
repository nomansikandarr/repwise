"use client";

import { toast } from "sonner";
import { saveMyPhoto } from "@/actions/media";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IMAGE_TYPES, MB, Uploader } from "@/components/uploader";
import { avatarUrl } from "@/lib/media";
import { initials } from "@/lib/utils";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; userId: string; name: string; image: string | null };

/** Upload a new profile photo. Opened from the account menu. */
export function PhotoDialog({ open, onOpenChange, userId, name, image }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Profile photo</DialogTitle>
          <DialogDescription>Shown in chat, on video sessions and next to your reviews. A clear photo of your face works best.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-2">
          <Avatar className="size-24 ring-1 ring-border">
            {image && <AvatarImage src={avatarUrl(image)} alt="" className="object-cover" />}
            <AvatarFallback className="bg-brand/15 text-2xl font-medium text-lime">{initials(name)}</AvatarFallback>
          </Avatar>
          <Uploader
            className="text-center"
            accept={IMAGE_TYPES}
            maxBytes={5 * MB}
            folder={`/avatars/${userId}`}
            onSave={saveMyPhoto}
            onDone={() => {
              toast.success("Photo updated");
              onOpenChange(false);
            }}
            label={image ? "Change photo" : "Upload photo"}
            hint="JPG, PNG or WebP, up to 5 MB."
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
