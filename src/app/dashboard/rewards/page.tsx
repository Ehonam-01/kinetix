import { redirect } from "next/navigation";

// Levels and their rewards belonged to the old network, switched off since
// 2026-12 (config/compensation.ts): old links land on the overview.
export default function RetiredNetworkPage() {
  redirect("/dashboard");
}
