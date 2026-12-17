import { BadgeCheck, Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CoachProfileForm } from "@/components/coach-profile-form";
import { PageTitle, Panel } from "@/components/dashboard-shell";
import { MediaImage } from "@/components/media-image";
import { IMAGE_TYPES, MB, Uploader } from "@/components/uploader";
import { saveCoachPhoto } from "@/actions/media";
import { TRANSFORMS } from "@/lib/media";
import { getMyTrainerProfile, requireUser } from "@/lib/dal";
import { PLACEHOLDER_PHOTO } from "@/lib/queries";

export const metadata: Metadata = { title: "Profile" };

export default async function TrainerProfilePage() {
  const user = await requireUser();
  const coach = await getMyTrainerProfile(user.id);
  if (!coach) notFound();

  return (
    <>
      <PageTitle
        title="Public profile"
        body="This is what clients see before they book you."
        action={
          <Link href={`/trainers/${coach.slug}`} className="eyebrow inline-flex h-11 items-center gap-2 rounded-sm border px-5 text-[11px] hover:border-foreground/40">
            <Eye className="size-4" /> View profile
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <CoachProfileForm
          values={{
            name: user.profile.displayName,
            city: user.profile.city ?? "",
            headline: coach.headline,
            bio: coach.bio,
            years: coach.yearsExperience,
            languages: coach.languages,
            specialties: coach.specialties,
          }}
        />

        <div className="space-y-6">
          <Panel title="Profile photo">
            <div className="p-5">
              <div className="relative aspect-[4/5] overflow-hidden rounded-md">
                <MediaImage
                  src={coach.photoUrl ?? PLACEHOLDER_PHOTO}
                  transformation={TRANSFORMS.trainerCard}
                  alt=""
                  fill
                  sizes="340px"
                  className="object-cover"
                  style={{ objectPosition: coach.photoFocus ?? undefined }}
                />
              </div>
              <Uploader
                className="mt-4"
                accept={IMAGE_TYPES}
                maxBytes={5 * MB}
                folder={`/avatars/${user.id}`}
                onSave={saveCoachPhoto}
                label="Replace photo"
                hint="JPG, PNG or WebP, up to 5 MB. Shown on your card, profile and in chat."
              />
            </div>
          </Panel>
          <Panel title="Verification">
            <div className="flex items-start gap-3 p-5 text-sm">
              <BadgeCheck className="text-lime size-5 shrink-0" />
              <p>
                <span className="font-medium">Verified coach</span>
                <span className="block text-muted-foreground">
                  Approved by the Repwise team
                  {coach.reviewedAt && ` on ${coach.reviewedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}.
                </span>
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
