type SupabaseAdministratorIdentity = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown>;
};

type SupabaseAdministratorAdminApi = {
  listUsers: (options: { page: number; perPage: number }) => Promise<{
    data: { users: SupabaseAdministratorIdentity[] };
    error: { message: string } | null;
  }>;
  updateUserById: (id: string, attributes: { email_confirm: true }) => Promise<{
    error: { message: string } | null;
  }>;
};

export class SupabaseAdministratorEmailError extends Error {}

export async function confirmSupabaseAdministratorEmail(
  localUserId: string,
  email: string,
  createAdminApi: () => { auth: { admin: SupabaseAdministratorAdminApi } },
): Promise<"confirmed" | "already-confirmed" | "missing"> {
  try {
    const admin = createAdminApi();
    const normalizedEmail = email.trim().toLowerCase();
    for (let page = 1; ; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const identityByLocalId = data.users.find(
        (candidate) => candidate.app_metadata?.schoolos_user_id === localUserId,
      );
      if (identityByLocalId && identityByLocalId.email?.trim().toLowerCase() !== normalizedEmail) {
        throw new SupabaseAdministratorEmailError(
          "The administrator email in Supabase does not match the school account. Reconcile the addresses before approval.",
        );
      }
      const identity = identityByLocalId ?? data.users.find(
        (candidate) => candidate.email?.trim().toLowerCase() === normalizedEmail,
      );
      if (identity) {
        if (
          identity.app_metadata?.schoolos_user_id
          && identity.app_metadata.schoolos_user_id !== localUserId
        ) {
          throw new SupabaseAdministratorEmailError(
            "The Supabase identity is linked to a different Kamlytics SchoolOS account. Resolve the account link before approval.",
          );
        }
        if (!identity.email_confirmed_at) {
          const { error: updateError } = await admin.auth.admin.updateUserById(identity.id, {
            email_confirm: true,
          });
          if (updateError) throw updateError;
          return "confirmed";
        }
        return "already-confirmed";
      }
      if (data.users.length < 1000) return "missing";
    }
  } catch (error) {
    if (error instanceof SupabaseAdministratorEmailError) throw error;
    console.error("Supabase email confirmation for school approval failed.", error);
    throw new SupabaseAdministratorEmailError(
      "Supabase could not prepare administrator sign-in. Check the Supabase Auth admin configuration and retry.",
    );
  }
}
