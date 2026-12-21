import { Badge } from "./ui";

export function MilestoneStatus({ status }: { status: "active" | "completed" | "failed" }) {
  if (status === "completed") return <Badge tone="success" dot className="shrink-0 whitespace-nowrap">Completed</Badge>;
  if (status === "failed") return <Badge tone="danger" dot className="shrink-0 whitespace-nowrap">Failed</Badge>;
  return <Badge tone="brand" dot className="shrink-0 whitespace-nowrap">Active</Badge>;
}