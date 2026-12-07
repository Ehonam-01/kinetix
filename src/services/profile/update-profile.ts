import "server-only";
import { updateProfileFields } from "@/repositories/profiles";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/schemas/profile";

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const { fullName, phone, country } = updateProfileSchema.parse(input);

  const profile = await updateProfileFields(userId, {
    fullName,
    phone: phone || null,
    country: country || null,
  });

  return { error: null, profile };
}
