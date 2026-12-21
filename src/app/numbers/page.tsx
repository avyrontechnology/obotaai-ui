"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Hash, PhoneCall } from "lucide-react";
import { OrgNumbers } from "@/components/settings/org-numbers";
import { TalkoDids } from "@/components/settings/talko-dids";
import { PageHeader } from "@/components/common/page-header";
import { RouteLoader } from "@/components/common/route-loader";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "inventory", label: "Phone Numbers", icon: PhoneCall, href: "/numbers" },
  { id: "talko", label: "Talko DIDs", icon: Hash, href: "/numbers?tab=talko" },
] as const;

function NumbersContent() {
  // Derived from the URL — no state, so no effect-to-state cascade.
  const tab = useSearchParams().get("tab") === "talko" ? "talko" : "inventory";

  return (
    <div className="flex flex-col flex-1 min-h-[100dvh] max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
      <PageHeader
        title="Phone"
        accent="Numbers"
        description="Providers, inventory and routing — connect a provider, add numbers, assign them to agents."
      />
      <div className="flex flex-wrap items-center gap-2 mb-8" role="tablist" aria-label="Number views">
        {TABS.map((option) => (
          <Link
            key={option.id}
            href={option.href}
            role="tab"
            aria-selected={tab === option.id}
            className={cn(
              "flex items-center gap-2 px-5 h-11 rounded-2xl text-sm font-medium border transition-all",
              tab === option.id
                ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20"
                : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-accent"
            )}
          >
            <option.icon className="w-4 h-4" aria-hidden="true" />
            {option.label}
          </Link>
        ))}
      </div>
      {tab === "talko" ? <TalkoDids /> : <OrgNumbers />}
    </div>
  );
}

export default function NumbersPage() {
  return (
    <Suspense fallback={<RouteLoader label="Loading numbers..." />}>
      <NumbersContent />
    </Suspense>
  );
}
