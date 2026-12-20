import { Badge } from "./ui";

export function MilestoneStatus({ status }: { status: "active" | "completed" | "failed" }) {
  if (status === "completed") return <Badge tone="success" dot>Completed</Badge>;
  if (status === "failed") return <Badge tone="danger" dot>Failed</Badge>;
  return <Badge tone="brand" dot>Active</Badge>;
}
