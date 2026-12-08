import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmSupabaseAdministratorEmail,
  SupabaseAdministratorEmailError,
} from "./supabase/administrator-email-confirmation";
import { selectSchoolApprovalAdministrator } from "./school-approval-policy";

const listUsers = vi.fn();
const updateUserById = vi.fn();
const createAdminApi = () => ({
  auth: {
    admin: { listUsers, updateUserById },
  },
});

describe("school approval policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prefers an already-verified administrator when multiple administrators exist", () => {
    const unverified = { id: "unverified", email: "pending@example.com", emailVerified: false };
    const verified = { id: "verified", email: "confirmed@example.com", emailVerified: true };

    expect(selectSchoolApprovalAdministrator([unverified, verified])).toBe(verified);
  });

  it("uses the only administrator when that account has not verified its email", () => {
    const administrator = { id: "admin-1", email: "admin@example.com", emailVerified: false };

    expect(selectSchoolApprovalAdministrator([administrator])).toBe(administrator);
    expect(selectSchoolApprovalAdministrator([])).toBeUndefined();
  });

  it("confirms the matching unverified Supabase identity for sign-in", async () => {
    listUsers.mockResolvedValue({
      data: { users: [{ id: "auth-1", email: "ADMIN@example.com", app_metadata: { schoolos_user_id: "local-1" } }] },
      error: null,
    });
    updateUserById.mockResolvedValue({ error: null });

    await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
      .resolves.toBe("confirmed");

    expect(updateUserById).toHaveBeenCalledWith("auth-1", { email_confirm: true });
  });

  it("does not mutate an identity that is already email-confirmed", async () => {
    listUsers.mockResolvedValue({
      data: { users: [{ id: "auth-1", email: "admin@example.com", email_confirmed_at: "2026-01-01T00:00:00Z" }] },
      error: null,
    });

    await expect(confirmSupabaseAdministratorEmail("local-1", "ADMIN@example.com", createAdminApi))
      .resolves.toBe("already-confirmed");

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("rejects an email identity linked to a different Kamlytics SchoolOS account", async () => {
    listUsers.mockResolvedValue({
      data: { users: [{ id: "auth-1", email: "admin@example.com", app_metadata: { schoolos_user_id: "other-local-user" } }] },
      error: null,
    });

    await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
      .rejects.toThrow(SupabaseAdministratorEmailError);

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("rejects a local account identity whose email differs from the school administrator email", async () => {
    listUsers.mockResolvedValue({
      data: { users: [{ id: "auth-1", email: "other@example.com", app_metadata: { schoolos_user_id: "local-1" } }] },
      error: null,
    });

    await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
      .rejects.toThrow(/does not match the school account/i);

    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("reports a missing Supabase identity so approval can use the saved-password fallback", async () => {
    listUsers.mockResolvedValue({ data: { users: [] }, error: null });

    await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
      .resolves.toBe("missing");
  });

  it("continues searching when the administrator is on a later Supabase Auth page", async () => {
    listUsers
      .mockResolvedValueOnce({
        data: { users: Array.from({ length: 1000 }, (_, index) => ({ id: `auth-${index}` })) },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { users: [{ id: "auth-target", email: "admin@example.com" }] },
        error: null,
      });
    updateUserById.mockResolvedValue({ error: null });

    await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
      .resolves.toBe("confirmed");

    expect(listUsers).toHaveBeenNthCalledWith(2, { page: 2, perPage: 1000 });
    expect(updateUserById).toHaveBeenCalledWith("auth-target", { email_confirm: true });
  });

  it("returns an actionable error when Supabase Auth cannot be queried", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    listUsers.mockResolvedValue({ data: { users: [] }, error: { message: "Auth API unavailable" } });

    try {
      await expect(confirmSupabaseAdministratorEmail("local-1", "admin@example.com", createAdminApi))
        .rejects.toThrow(/Supabase could not prepare administrator sign-in/i);
    } finally {
      consoleError.mockRestore();
    }
  });
});
