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

Application-generated transactional emails (school invoices, fee invoices and receipts, approvals, administrator setup, and new-device notices) receive the shared Kamlytics SchoolOS HTML frame in `src/lib/branded-email.ts`. The public contact form currently prepares a message in the visitor's email application; it does not send an application-generated HTML email.
