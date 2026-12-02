import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Loader2, ShieldCheck } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";

type VerifiedCertificate = {
  display_name: string;
  level_title: string;
  certificate_title: string;
  verified_hours: number;
  contribution_start: string | null;
  contribution_end: string | null;
  subjects: string[];
  learners_supported: number;
  verification_code: string;
  issued_at: string;
  issuer_name: string;
  founder_signature: string;
};

export const Route = createFileRoute("/certificate/$verificationCode")({
  head: () => ({
    meta: [
      { title: "Certificate verification — Learnova" },
      { name: "description", content: "Verify a Learnova Impact certificate and its recorded volunteer contribution details." },
      { property: "og:title", content: "Certificate verification — Learnova" },
      { property: "og:description", content: "Confirm a Learnova Impact certificate's recorded volunteer recognition details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CertificateVerificationPage,
});

function CertificateVerificationPage() {
  const { verificationCode } = Route.useParams();
  const [certificate, setCertificate] = useState<VerifiedCertificate | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const code = verificationCode.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(code)) {
      setLoading(false);
      return;
    }
    supabase.rpc("verify_impact_certificate", { _verification_code: code }).then(({ data, error }) => {
      if (!active) return;
      setCertificate(error ? null : ((data?.[0] ?? null) as VerifiedCertificate | null));
      setLoading(false);
    });
    return () => { active = false; };
  }, [verificationCode]);

  const period = certificate?.contribution_start && certificate.contribution_end
    ? `${format(new Date(certificate.contribution_start), "MMM d, yyyy")} – ${format(new Date(certificate.contribution_end), "MMM d, yyyy")}`
    : certificate?.contribution_start
      ? format(new Date(certificate.contribution_start), "MMM d, yyyy")
      : "Verified Learnova contributions";

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto grid min-h-[65vh] max-w-3xl content-center px-4 py-16">
        {loading ? <div className="grid min-h-48 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div> : certificate ? (
          <section className="space-y-6 border-y border-border/70 py-10" aria-labelledby="verified-title">
            <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-lg bg-primary/10 text-primary"><BadgeCheck className="h-6 w-6" /></span><div><p className="text-xs font-semibold uppercase text-primary">Verified Learnova certificate</p><h1 id="verified-title" className="mt-1 text-2xl font-bold">{certificate.certificate_title}</h1></div></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <VerificationField label="Awarded to" value={certificate.display_name} />
              <VerificationField label="Impact level" value={certificate.level_title} />
              <VerificationField label="Verified volunteer hours" value={`${Number(certificate.verified_hours).toFixed(2).replace(/\.00$/, "")} hours`} />
              <VerificationField label="Contribution period" value={period} />
              <VerificationField label="Subjects and skills" value={certificate.subjects.length ? certificate.subjects.join(", ") : "Community learning"} />
              <VerificationField label="Learners supported" value={String(certificate.learners_supported)} />
              <VerificationField label="Issued by" value={certificate.issuer_name} />
              <VerificationField label="Founder signature" value={certificate.founder_signature} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" /> Issued {format(new Date(certificate.issued_at), "MMMM d, yyyy")}</span><span>Certificate ID: {certificate.verification_code}</span></div>
            <p className="text-xs text-muted-foreground">This is a Learnova recognition award and is not an official school-service record.</p>
          </section>
        ) : (
          <section className="py-10 text-center">
            <ShieldCheck className="mx-auto h-9 w-9 text-muted-foreground" />
            <h1 className="mt-4 text-2xl font-bold">Certificate not found</h1>
            <p className="mt-2 text-sm text-muted-foreground">This code does not match an issued Learnova certificate.</p>
          </section>
        )}
        <div className="mt-6 text-center"><Link to="/"><Button variant="outline">Back to Learnova</Button></Link></div>
      </main>
      <Footer />
    </div>
  );
}

function VerificationField({ label, value }: { label: string; value: string }) {
  return <div className="border-b border-border/60 pb-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>;
}