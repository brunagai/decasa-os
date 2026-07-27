import { redirect } from "next/navigation";

/** Legacy Portuguese UI — redirected to the Stage 8 follow-ups screen. */
export default function LegacyPage() {
  redirect("/follow-ups");
}
