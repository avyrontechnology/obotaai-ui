import {
  Megaphone,
  MessageSquare,
  Search,
  SlidersHorizontal,
  SquarePlus,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { AgentFocus, ReferralSource } from "@/lib/schemas/onboarding";

export interface FocusOption {
  value: AgentFocus;
  title: string;
  description: string;
  icon: LucideIcon;
}

export const FOCUS_OPTIONS: FocusOption[] = [
  {
    value: "customer_support",
    title: "Customer support",
    description: "Answer questions and resolve tickets.",
    icon: MessageSquare,
  },
  {
    value: "sales",
    title: "Sales",
    description: "Qualify leads and book meetings.",
    icon: TrendingUp,
  },
  {
    value: "operations",
    title: "Operations",
    description: "Automate internal requests and workflows.",
    icon: SlidersHorizontal,
  },
  {
    value: "marketing",
    title: "Marketing",
    description: "Draft campaigns and repurpose content.",
    icon: Megaphone,
  },
  {
    value: "research",
    title: "Research",
    description: "Gather, summarize and compare information.",
    icon: Search,
  },
  {
    value: "something_else",
    title: "Something else",
    description: "Describe it in your own words.",
    icon: SquarePlus,
  },
];

export interface ReferralOption {
  value: ReferralSource;
  label: string;
}

export const REFERRAL_OPTIONS: ReferralOption[] = [
  { value: "linkedin", label: "LinkedIn" },
  { value: "friend_or_colleague", label: "Friend or colleague" },
  { value: "google_search", label: "Google search" },
  { value: "youtube", label: "YouTube" },
  { value: "newsletter_or_blog", label: "Newsletter or blog" },
  { value: "event_or_meetup", label: "Event or meetup" },
  { value: "other", label: "Other" },
];
