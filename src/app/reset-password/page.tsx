import { PasswordResetAccess } from "@/components/password-reset-access";
import { MarketingFooter } from "@/components/marketing-footer";

export default function ResetPasswordPage() {
  return (
    <main className="auth-entry-page flex min-h-dvh flex-col bg-[#f7f7fa]">
      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <p className="text-sm font-semibold text-violet-700">Kamlytics SchoolOS</p>
          <h1 className="mt-6 text-2xl font-bold text-slate-950">Choose a new password</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Set a new password for your Kamlytics SchoolOS account.</p>
          <PasswordResetAccess />
        </section>
      </div>
      <MarketingFooter />
    </main>
  );
}
