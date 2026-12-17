"use client";

import { Camera, LayoutDashboard, LogOut, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PhotoDialog } from "@/components/photo-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarUrl } from "@/lib/media";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth/client";
import { initials } from "@/lib/utils";

type Props = {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: "client" | "trainer" | "admin";
  /** Show name + role next to the avatar (dashboard header). */
  showName?: boolean;
};

const ROLE_LABEL = { client: "Member", trainer: "Coach", admin: "Admin" };

export function UserMenu({ userId, name, email, image, role, showName }: Props) {
  const [signingOut, setSigningOut] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    // A full page load, not a client navigation: it drops the Stream chat and
    // video connections, so the next user never inherits this user's session.
    window.location.assign(window.location.origin);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Avatar className="size-8 ring-1 ring-border">
          {image && <AvatarImage src={avatarUrl(image)} alt="" className="object-cover" />}
          <AvatarFallback className="bg-brand/15 text-xs font-medium text-lime">{initials(name)}</AvatarFallback>
        </Avatar>
        {showName && (
          <span className="hidden text-left text-sm leading-tight sm:block">
            <span className="block font-medium">{name}</span>
            <span className="text-xs text-muted-foreground">{ROLE_LABEL[role]}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium">{name}</div>
          <div className="truncate text-xs text-muted-foreground">{email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard">
            <LayoutDashboard /> Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setPhotoOpen(true)}>
          <Camera /> Profile photo
        </DropdownMenuItem>
        {role === "trainer" && (
          <DropdownMenuItem asChild>
            <Link href="/trainer/profile">
              <UserRound /> Coach profile
            </Link>
          </DropdownMenuItem>
        )}
        {role === "admin" && (
          <DropdownMenuItem asChild>
            <Link href="/admin/applications">
              <ShieldCheck /> Admin
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} disabled={signingOut}>
          <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
      {/* The menu root renders no element, so the dialog can live here and outlast the closed menu. */}
      <PhotoDialog open={photoOpen} onOpenChange={setPhotoOpen} userId={userId} name={name} image={image} />
    </DropdownMenu>
  );
}
