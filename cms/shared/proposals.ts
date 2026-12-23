import type { User } from "./model";

export type ProposalData = {
  kind: "recommend" | "submit";
  title: string;
  description: string;
  links: string[];
  email?: string;
};
export type Proposal = {
  id: number;
  data: ProposalData;
  status: "pending" | "accepted" | "rejected";
  created: string;
  reviewed: string | null;
  reviewer: string | null;
  project: string | null;
};
export const canReview = (user: User) =>
  user.root ||
  (user.role === "admin" &&
    user.scope === "all" &&
    user.rights.includes("create") &&
    user.rights.includes("edit") &&
    user.rights.includes("publish"));
export function platform(url: string) {
  const host = new URL(url).hostname;
  if (host === "play.google.com") return "Android";
  if (host === "apps.apple.com" || host === "itunes.apple.com") return "iOS";
  return "Web";
}
