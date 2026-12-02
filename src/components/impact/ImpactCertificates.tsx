import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Award, BadgeCheck, BookOpen, Download, Globe2, HeartHandshake, Loader2, Sparkles } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { getImpactAchievements, getImpactProgress, IMPACT_LEVELS, isValidPreparationHours, PREPARATION_MAX_HOURS, type ImpactContribution } from "@/lib/impact";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Contribution = Database["public"]["Tables"]["volunteer_contributions"]["Row"];
type Certificate = Database["public"]["Tables"]["impact_certificates"]["Row"];
type CompletedSession = { id: string; title: string; started_at: string | null; ends_at: string | null };
type ActivityKind = "preparation" | "mentoring" | "initiative" | "campaign";

const ACTIVITY_OPTIONS: { value: ActivityKind; label: string }[] = [
  { value: "preparation", label: "Teaching preparation" },
  { value: "mentoring", label: "Learner mentoring" },
  { value: "initiative", label: "Learning initiative" },
  { value: "campaign", label: "Learnova learning campaign" },
];

export function ImpactCertificates({ userId }: { userId: string }) {
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [completedSessions, setCompletedSessions] = useState<CompletedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [kind, setKind] = useState<ActivityKind>("preparation");
  const [relatedSessionId, setRelatedSessionId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [hours, setHours] = useState("0.5");
  const [learners, setLearners] = useState("0");
  const [countries, setCountries] = useState("");
  const [startedOn, setStartedOn] = useState("");
  const [endedOn, setEndedOn] = useState("");

  const load = async () => {
    const [{ data: contributionRows }, { data: certificateRows }, { data: sessionRows }] = await Promise.all([
      supabase.from("volunteer_contributions").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      supabase.from("impact_certificates").select("*").eq("user_id", userId).order("milestone_hours", { ascending: true }),
      supabase.from("sessions").select("id, title, started_at, ends_at").eq("tutor_id", userId).eq("status", "ended").not("started_at", "is", null).order("ends_at", { ascending: false }).limit(50),
    ]);
    setContributions((contributionRows ?? []) as Contribution[]);
    setCertificates((certificateRows ?? []) as Certificate[]);
    setCompletedSessions((sessionRows ?? []) as CompletedSession[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [userId]);

  const approved = useMemo(() => contributions.filter((item) => item.status === "approved"), [contributions]);
  const totalHours = approved.reduce((sum, item) => sum + Number(item.verified_hours), 0);
  const totalLearners = approved.reduce((sum, item) => sum + item.verified_learners, 0);
  const pendingCount = contributions.filter((item) => item.status === "pending").length;
  const progress = getImpactProgress(totalHours);
  const achievements = getImpactAchievements(approved as ImpactContribution[], totalLearners);
  const preparationSession = completedSessions.find((session) => session.id === relatedSessionId);
  const parsedHours = Number(hours);

  const submitContribution = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !description.trim() || !subject.trim() || !Number.isFinite(parsedHours) || parsedHours <= 0) {
      toast.error("Add the activity details and a valid number of hours.");
      return;
    }
    if (kind === "preparation" && (!relatedSessionId || !isValidPreparationHours(parsedHours))) {
      toast.error("Choose a completed session. Preparation is limited to 30 minutes per session.");
      return;
    }
    if (kind !== "preparation" && (!startedOn || !endedOn || endedOn < startedOn)) {
      toast.error("Add a valid contribution period.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("volunteer_contributions").insert({
      user_id: userId,
      activity_kind: kind,
      title: title.trim(),
      description: description.trim(),
      subject: subject.trim(),
      requested_hours: parsedHours,
      claimed_learners: Math.max(0, Math.floor(Number(learners) || 0)),
      claimed_countries: countries.split(/[\n,]/).map((country) => country.trim()).filter(Boolean),
      started_at: kind === "preparation" ? preparationSession?.started_at : new Date(`${startedOn}T00:00:00`).toISOString(),
      ended_at: kind === "preparation" ? preparationSession?.ends_at : new Date(`${endedOn}T23:59:59`).toISOString(),
      related_session_id: kind === "preparation" ? relatedSessionId : null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message.includes("volunteer_preparation_one_per_session_idx")
        ? "Preparation for this session has already been submitted."
        : error.message);
      return;
    }
    toast.success("Contribution sent for Learnova review.");
    setTitle("");
    setDescription("");
    setSubject("");
    setLearners("0");
    setCountries("");
    setStartedOn("");
    setEndedOn("");
    await load();
  };

  const downloadCertificate = async (certificate: Certificate) => {
    setDownloading(certificate.id);
    try {
      const { makeImpactCertificatePdf, downloadPdf } = await import("@/lib/impact-certificate-pdf");
      const verificationUrl = `${window.location.origin}/certificate/${certificate.verification_code}`;
      const bytes = await makeImpactCertificatePdf(certificate, verificationUrl);
      const safeName = certificate.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      downloadPdf(bytes, `learnova-${safeName || "educator"}-${certificate.milestone_hours}-hours.pdf`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create certificate.");
    } finally {
      setDownloading(null);
    }
  };

  const sectionName = progress.next ? `${progress.next.hours} hours · ${progress.next.level}` : "All Learnova milestones complete";

  return (
    <section className="space-y-5 border-t border-border/70 pt-6" aria-labelledby="impact-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><Award className="h-4 w-4 text-primary" /> Learnova Impact</p>
          <h2 id="impact-title" className="mt-1 text-xl font-bold">Teaching that makes a difference</h2>
        </div>
        <Badge variant="outline" className="rounded-full">Learnova recognition, not official school-service hours</Badge>
      </div>

      {loading ? <div className="grid min-h-24 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
        <>
          <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
            <div className="space-y-4 rounded-lg border border-border/70 bg-card/60 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium">Verified volunteer hours</span>
                <span className="text-2xl font-bold tabular-nums">{totalHours.toFixed(2).replace(/\.00$/, "")}<span className="ml-1 text-xs font-medium text-muted-foreground">hrs</span></span>
              </div>
              <Progress value={progress.progress} className="h-2.5" aria-label="Impact milestone progress" />
              <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>{sectionName}</span>
                {progress.next && <span>{progress.remaining.toFixed(2).replace(/\.00$/, "")} hours to go</span>}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                {IMPACT_LEVELS.map((level) => {
                  const achieved = totalHours >= level.hours;
                  return (
                    <div key={level.hours} className={`flex min-h-16 items-start gap-2 rounded-md border p-2.5 ${achieved ? "border-primary/40 bg-primary/5" : "border-border/60"}`}>
                      {achieved ? <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-border" aria-hidden="true" />}
                      <div><p className="text-xs font-semibold">{level.hours} hours</p><p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{level.level}</p></div>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">{pendingCount ? `${pendingCount} contribution${pendingCount === 1 ? "" : "s"} awaiting review.` : "Only Learnova-reviewed contributions count toward awards."}</p>
            </div>

            <div className="space-y-3 rounded-lg border border-border/70 bg-card/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Your certificates</h3>
                <span className="text-xs text-muted-foreground">{certificates.length} earned</span>
              </div>
              {certificates.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Your first certificate appears here after you reach 5 verified hours.</p>
              ) : (
                <ul className="space-y-2">
                  {certificates.map((certificate) => (
                    <li key={certificate.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-b-0">
                      <div className="min-w-0"><p className="text-sm font-medium">{certificate.certificate_title}</p><p className="text-xs text-muted-foreground">{certificate.milestone_hours}h milestone · {Number(certificate.verified_hours).toFixed(2).replace(/\.00$/, "")} verified hours · {format(new Date(certificate.issued_at), "MMM d, yyyy")}</p></div>
                      <Button type="button" size="sm" variant="outline" onClick={() => void downloadCertificate(certificate)} disabled={downloading === certificate.id} aria-label={`Download ${certificate.certificate_title}`}>
                        {downloading === certificate.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}<span className="sr-only">Download</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-border/70 pt-5">
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /><h3 className="text-sm font-semibold">Special achievements</h3></div>
            {achievements.length ? (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {achievements.map((achievement) => <li key={achievement.key} className="flex items-start gap-2 rounded-md border border-border/70 p-3"><Award className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><p className="text-xs font-semibold">{achievement.name}</p><p className="mt-1 text-xs text-muted-foreground">{achievement.detail}</p></div></li>)}
              </ul>
            ) : <p className="text-xs text-muted-foreground">Your reviewed teaching milestones will unlock badges here.</p>}
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><BookOpen className="h-3 w-3" /> {totalLearners} learners supported</span><span className="inline-flex items-center gap-1"><Globe2 className="h-3 w-3" /> Countries are verified by Learnova reviewers</span></div>
          </div>

          <details className="group border-t border-border/70 pt-5">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><HeartHandshake className="h-4 w-4 text-primary" /> Submit a contribution for review</summary>
            <form onSubmit={submitContribution} className="mt-4 grid gap-4 rounded-lg border border-border/70 bg-card/40 p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Contribution type</Label>
                <Select value={kind} onValueChange={(value) => { const next = value as ActivityKind; setKind(next); setHours(next === "preparation" ? "0.5" : "1"); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ACTIVITY_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {kind === "preparation" ? (
                <div className="space-y-2"><Label htmlFor="impact-session">Completed session</Label><Select value={relatedSessionId} onValueChange={setRelatedSessionId}><SelectTrigger id="impact-session"><SelectValue placeholder="Choose your session" /></SelectTrigger><SelectContent>{completedSessions.map((session) => <SelectItem key={session.id} value={session.id}>{session.title}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">Preparation credit is limited to 30 minutes once per completed session.</p></div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label htmlFor="impact-start">From</Label><Input id="impact-start" type="date" value={startedOn} onChange={(event) => setStartedOn(event.target.value)} required /></div>
                  <div className="space-y-2"><Label htmlFor="impact-end">To</Label><Input id="impact-end" type="date" value={endedOn} onChange={(event) => setEndedOn(event.target.value)} required /></div>
                </div>
              )}
              <div className="space-y-2"><Label htmlFor="impact-title-input">Activity name</Label><Input id="impact-title-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="What did you contribute?" /></div>
              <div className="space-y-2"><Label htmlFor="impact-subject">Subject or skill</Label><Input id="impact-subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={80} required placeholder="e.g. Mathematics, English, coding" /></div>
              <div className="space-y-2"><Label htmlFor="impact-hours">Hours contributed</Label><Input id="impact-hours" type="number" min="0.01" max={kind === "preparation" ? PREPARATION_MAX_HOURS : 24} step="0.01" value={hours} onChange={(event) => setHours(event.target.value)} required /><p className="text-xs text-muted-foreground">Requested hours are reviewed before they count.</p></div>
              <div className="space-y-2"><Label htmlFor="impact-learners">Learners supported</Label><Input id="impact-learners" type="number" min="0" step="1" value={learners} onChange={(event) => setLearners(event.target.value)} required /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="impact-description">What happened?</Label><Textarea id="impact-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1600} required placeholder="Describe your contribution and how it can be verified." /></div>
              {kind !== "preparation" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="impact-countries">Countries supported, if relevant</Label><Input id="impact-countries" value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="Separate countries with commas" /></div>}
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2"><p className="max-w-xl text-xs text-muted-foreground">No hours are awarded until Learnova reviews the contribution. Preparation entries are capped at 30 minutes per completed session.</p><Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <HeartHandshake className="h-4 w-4" />} Send for review</Button></div>
            </form>
          </details>
        </>
      )}
    </section>
  );
}