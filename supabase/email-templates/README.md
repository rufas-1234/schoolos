# Kamlytics SchoolOS email templates

These HTML files are the source templates for Supabase Auth email messages. In the Supabase dashboard, open **Authentication → Emails → Templates**, select the matching message, paste the file contents into **Body**, and use the matching subject:

| File | Supabase template | Subject |
|---|---|---|
| `confirm-sign-up.html` | Confirm sign up | Confirm your Kamlytics SchoolOS email |
| `invite-user.html` | Invite user | Your Kamlytics SchoolOS invitation |
| `magic-link-or-otp.html` | Magic link or OTP | Your Kamlytics SchoolOS sign-in link |
| `change-email-address.html` | Change email address | Confirm your new Kamlytics SchoolOS email |
| `reset-password.html` | Reset password | Reset your Kamlytics SchoolOS password |
| `reauthentication.html` | Reauthentication | Your Kamlytics SchoolOS identity verification code: `{{ .Token }}` |

The templates use Supabase's `{{ .SiteURL }}`, `{{ .ConfirmationURL }}`, and `{{ .Token }}` variables as appropriate. The project Site URL should remain `https://www.kamlytics.com`; the logo is served from `/schoolos-favicon-192.png`.

Application-generated transactional emails (school invoices, fee invoices and receipts, school approval requests, administrator setup, and new-device notices) receive the shared Kamlytics SchoolOS HTML frame in `src/lib/branded-email.ts` and use the sender display name **Kamlytics SchoolOS**. A successful public school signup sends the administrator a receipt confirming that the school is pending platform approval. The public contact and demo forms send validated inquiries to `CONTACT_EMAIL` (or `SMTP_FROM_EMAIL` when no separate recipient is configured) through the configured SMTP service, using the visitor's address as reply-to. Submitters receive a branded confirmation email at their own address. Demo requests include the preferred date, time, phone number, and areas of interest; the team follows up to confirm the appointment. Submission attempts are rate limited by client IP, and confirmation emails are additionally limited by submitter address.
