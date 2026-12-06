export function isOwnedUserProfilePhotoKey(userId: string, objectKey: string | null): objectKey is string {
  const prefix = `${userId}/`;
  return Boolean(objectKey?.startsWith(prefix) && objectKey.length > prefix.length);
}
