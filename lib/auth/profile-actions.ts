"use server";

import { revalidatePath } from "next/cache";
import {
  actionData,
  actionError,
  internalError,
  parseActionInput,
  requireActionUser,
  type ActionResult,
} from "@/lib/server/action";
import { profileUpdateSchema } from "@/lib/schemas/domain";
import { AVATAR_BUCKET, AVATAR_MAX_UPLOAD_BYTES, avatarPath, avatarUrl, sniffAvatarType } from "@/lib/profile/avatar";

/**
 * Update the current user's display name.
 * Never accepts a user_id from the client — always scopes to getUser().
 */
export async function updateProfileAction(
  input: unknown
): Promise<ActionResult<{ full_name: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const parsed = parseActionInput(profileUpdateSchema, input);
  if ("error" in parsed) return parsed;

  const fullName = parsed.data.full_name;

  const { error: profileError } = await auth.supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", auth.user.id);

  if (profileError) {
    return actionError("INTERNAL_ERROR", "Profile could not be updated.");
  }

  const { error: metaError } = await auth.supabase.auth.updateUser({
    data: { full_name: fullName },
  });

  if (metaError) {
    return actionError("INTERNAL_ERROR", "Profile could not be updated.");
  }

  return actionData({ full_name: fullName });
}

/**
 * Save the (client-compressed) profile photo. The server re-checks size and
 * magic bytes, writes avatars/<uid>/avatar and stores the upload time as the
 * cache-busting version.
 */
export async function uploadAvatarAction(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const file = formData.get("avatar");
  if (!(file instanceof Blob) || file.size === 0) return actionError("VALIDATION_ERROR", "Izaberi sliku.");
  if (file.size > AVATAR_MAX_UPLOAD_BYTES) return actionError("VALIDATION_ERROR", "Slika je prevelika.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = sniffAvatarType(bytes);
  if (!contentType) return actionError("VALIDATION_ERROR", "Dozvoljene su samo slike (WebP ili JPEG).");

  const { error: uploadError } = await auth.supabase.storage
    .from(AVATAR_BUCKET)
    .upload(avatarPath(auth.user.id), bytes, { contentType, upsert: true, cacheControl: "31536000" });
  if (uploadError) return internalError("avatar.upload", { message: uploadError.message });

  const version = Date.now();
  const { error } = await auth.supabase.from("profiles").update({ avatar_version: version }).eq("id", auth.user.id);
  if (error) return internalError("avatar.profile", error);

  revalidatePath("/", "layout");
  return actionData({ url: avatarUrl(auth.user.id, version)! });
}

/** Remove the profile photo (file + version); the initials come back. */
export async function removeAvatarAction(): Promise<ActionResult<null>> {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const { error } = await auth.supabase.from("profiles").update({ avatar_version: null }).eq("id", auth.user.id);
  if (error) return internalError("avatar.remove", error);
  // Best effort: the profile no longer points at the file, so a leftover object is harmless.
  await auth.supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(auth.user.id)]).catch(() => null);

  revalidatePath("/", "layout");
  return actionData(null);
}
