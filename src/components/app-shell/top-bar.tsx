"use client";

import { Building2, ChevronDown, KeyRound, LogOut, Menu } from "lucide-react";
import Link from "next/link";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/sign-out";

export type TopBarProps = {
  fullName: string;
  username: string;
  entityName: string;
  orgId: number;
  branchLabel: string;
  navOpen: boolean;
  navId: string;
  onOpenNav: () => void;
};

export function TopBar({
  fullName,
  username,
  entityName,
  orgId,
  branchLabel,
  navOpen,
  navId,
  onOpenNav,
}: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4">
      <button
        type="button"
        onClick={onOpenNav}
        aria-label="Open navigation"
        aria-expanded={navOpen}
        aria-controls={navId}
        className="-ml-1 rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-secondary-foreground lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      <span className="flex min-w-0 items-center gap-2 rounded-md bg-secondary px-2.5 py-1.5 text-sm font-medium text-secondary-foreground">
        <Building2 className="size-4 shrink-0" />
        <span className="truncate">{branchLabel}</span>
      </span>

      <div className="flex-1" />

      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {fullName.slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden max-w-32 truncate sm:inline">{fullName}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            {fullName}
            <span className="font-mono text-xs font-normal text-muted-foreground">
              @{username}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="flex flex-col gap-0.5 text-xs font-normal text-muted-foreground">
            {entityName}
            <span className="font-mono">Org ID {orgId}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/change-password">
              <KeyRound />
              Change password
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              void signOut();
            }}
          >
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
