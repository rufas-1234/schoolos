import { AccountSecurityContent } from "@/components/account-security-content";
import { requireSchoolMember } from "@/lib/access-control";

export const dynamic = "force-dynamic";

export default async function AdminAccountSecurityPage() {
  const context = await requireSchoolMember();
  return (
    <AccountSecurityContent
      schoolName={context.schoolName}
      userName={context.user.name}
      hasProfilePhoto={Boolean(context.user.image?.startsWith(`${context.user.id}/`))}
      profilePhotoVersion={context.user.image?.startsWith(`${context.user.id}/`) ? context.user.image : null}
    />
  );
}
