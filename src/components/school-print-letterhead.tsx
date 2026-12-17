import Image from "next/image";
import { schoolLogoSource } from "@/lib/school-logo";

export function SchoolPrintLetterhead({
  schoolName,
  motto,
  logoUrl,
  address,
  phone,
  email,
}: {
  schoolName: string;
  motto?: string | null;
  logoUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  const logo = schoolLogoSource(logoUrl ?? null);
  const contacts = [address, [phone, email].filter(Boolean).join(" · ")].filter(Boolean);

  return (
    <header className="school-print-letterhead">
      {logo && <Image src={logo} unoptimized loading="eager" width={96} height={96} alt={`${schoolName} logo`} />}
      <h1>{schoolName}</h1>
      {motto && <p className="school-print-motto">{motto}</p>}
      {contacts.map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}
    </header>
  );
}
