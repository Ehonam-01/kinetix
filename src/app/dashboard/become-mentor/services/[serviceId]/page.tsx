import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db/client";
import { findMentorProfileByUserId } from "@/repositories/mentors";
import { findMentorServiceWithOptions } from "@/repositories/mentor-services";
import { requireMemberArea } from "@/services/auth/current-user";
import { isUuid } from "@/lib/utils";
import { ServiceForm } from "../service-form";

export default async function EditMentorServicePage(
  props: PageProps<"/dashboard/become-mentor/services/[serviceId]">,
) {
  const { serviceId } = await props.params;
  const { profile } = await requireMemberArea();
  const mentor = await findMentorProfileByUserId(db, profile.id);
  if (mentor?.status !== "APPROVED") redirect("/dashboard/become-mentor");
  if (!isUuid(serviceId)) notFound();

  const service = await findMentorServiceWithOptions(db, serviceId);
  if (!service || service.mentorUserId !== profile.id) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/dashboard/become-mentor/services"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        Mes services
      </Link>
      <h1 className="text-2xl font-semibold">Modifier le service</h1>
      <ServiceForm
        serviceId={service.id}
        isPublished={service.status === "PUBLISHED"}
        initial={{
          title: service.title,
          category: service.category,
          description: service.description,
          thumbnailUrl: service.thumbnailUrl,
          options: service.options.map((o) => ({
            name: o.name,
            price: o.price,
            description: o.description,
          })),
        }}
      />
    </div>
  );
}
