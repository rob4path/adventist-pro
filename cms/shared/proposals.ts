import { recognize } from "./links.js";
import { allowed, type User } from "./model";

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
export const canReview = (user: User) => allowed(user, "review");
export function platform(url: string) {
  const type = recognize(url)?.type;
  return type === "Android" || type === "iOS" ? type : "Web";
}
