import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { matchesFileSignature } from "@/lib/file-signature";
import { isOwnedUserProfilePhotoKey } from "@/lib/profile-photo-policy";
import { getBoundedRequest, maxUploadRequestBodyBytes } from "@/lib/request-body-limit";
import { getObjectStorage, isObjectStorageConfigured } from "@/lib/storage";
import { hasImageCacheKey, setPrivateImageCacheHeaders } from "@/lib/image-cache";

export const runtime = "nodejs";

const maxFileSize = 4 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

async function getActiveUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const [signedInUser] = await db.select({
    id: user.id,
    image: user.image,
    isActive: user.isActive,
  }).from(user).where(eq(user.id, session.user.id)).limit(1);

  return signedInUser?.isActive ? signedInUser : null;
}

export async function GET(request: Request) {
  const signedInUser = await getActiveUser();
  if (!signedInUser) {
    return Response.json({ error: "Sign in to view your profile photo." }, { status: 401 });
  }
  if (!isOwnedUserProfilePhotoKey(signedInUser.id, signedInUser.image)) {
    return Response.json({ error: "Profile photo not found." }, { status: 404 });
  }

  try {
    if (!hasImageCacheKey(request, signedInUser.image)) {
      return Response.json({ error: "Profile photo not found." }, {
        status: 404,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const response = await getObjectStorage().downloadObject({
      objectKey: signedInUser.image,
      fileName: "profile-photo",
      disposition: "inline",
    });
    if (!response) return Response.json({ error: "Profile photo not found." }, { status: 404 });

    const responseHeaders = new Headers(response.headers);
    setPrivateImageCacheHeaders(responseHeaders);
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch (error) {
    console.error("Profile photo retrieval failed.", error);
    return Response.json({ error: "Your profile photo could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const signedInUser = await getActiveUser();
  if (!signedInUser) {
    return Response.json({ error: "Sign in to upload a profile photo." }, { status: 401 });
  }

  const bounded = await getBoundedRequest(request, maxUploadRequestBodyBytes);
  if (!bounded.ok) return bounded.response;

  let formData: FormData;
  try {
    formData = await bounded.request.formData();
  } catch {
    return Response.json({ error: "The uploaded form data could not be read." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image file for your profile photo." }, { status: 400 });
  }
  if (file.size === 0 || file.size > maxFileSize || !allowedTypes.has(file.type)) {
    return Response.json({ error: "Choose a PNG, JPEG, or WebP image no larger than 4 MB." }, { status: 400 });
  }
  let body: Uint8Array;
  try {
    body = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    console.error("Profile photo request body could not be read.", error);
    return Response.json({ error: "The selected photo could not be read." }, { status: 400 });
  }
  if (!matchesFileSignature(file.type, body)) {
    return Response.json({ error: "The selected file contents do not match a supported image format." }, { status: 400 });
  }

  let storage: ReturnType<typeof getObjectStorage>;
  try {
    if (!isObjectStorageConfigured()) {
      return Response.json({ error: "Photo uploads are unavailable because object storage is not configured." }, { status: 503 });
    }
    storage = getObjectStorage();
  } catch (error) {
    console.error("Profile photo storage configuration failed.", error);
    return Response.json({ error: "Photo uploads are currently unavailable." }, { status: 503 });
  }

  let uploadedObjectKey: string;
  try {
    const uploaded = await storage.uploadObject({
      contentType: file.type,
      fileName: file.name,
      schoolPublicId: signedInUser.id,
      body,
    });
    uploadedObjectKey = uploaded.objectKey;
  } catch (error) {
    console.error("Profile photo upload failed.", error);
    return Response.json({ error: "Your profile photo could not be uploaded." }, { status: 500 });
  }

  try {
    await db.update(user).set({ image: uploadedObjectKey }).where(eq(user.id, signedInUser.id));
  } catch (error) {
    try {
      await storage.deleteObject(uploadedObjectKey);
    } catch (cleanupError) {
      console.error("Could not clean up an unlinked profile photo.", cleanupError);
    }
    console.error("Profile photo could not be saved to the user account.", error);
    return Response.json({ error: "Your profile photo could not be saved." }, { status: 500 });
  }

  if (isOwnedUserProfilePhotoKey(signedInUser.id, signedInUser.image)) {
    try {
      await storage.deleteObject(signedInUser.image);
    } catch (error) {
      console.error("The previous profile photo could not be removed from storage.", error);
    }
  }

  return Response.json({ success: true, version: uploadedObjectKey });
}
