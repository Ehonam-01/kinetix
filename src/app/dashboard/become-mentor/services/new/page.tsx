import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db/client";
import { findMentorProfileByUserId } from "@/repositories/mentors";
import { requireMemberArea } from "@/services/auth/current-user";
import { ServiceForm } from "../service-form";

export default async function NewMentorServicePage() {
  const { profile } = await requireMemberArea();
  const mentor = await findMentorProfileByUserId(db, profile.id);
  if (mentor?.status !== "APPROVED") redirect("/dashboard/become-mentor");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/dashboard/become-mentor/services"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        Mes services
      </Link>
      <h1 className="text-2xl font-semibold">Nouveau service</h1>
      <ServiceForm
        serviceId={null}
        isPublished={false}
        initial={{
          title: "",
          category: mentor.category,
          description: "",
          thumbnailUrl: null,
          options: [],
        }}
      />
    </div>
  );
}
