import { useEffect, useState } from "react";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Contribution = Database["public"]["Tables"]["volunteer_contributions"]["Row"];

export function ImpactReviewQueue() {
  const [items, setItems] = useState<Contribution[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from("volunteer_contributions").select("*").eq("status", "pending").order("created_at", { ascending: true });
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    const rows = (data ?? []) as Contribution[];
    setItems(rows);
    if (rows.length) {
      const { data: profiles } = await supabase.from("profiles").select("id, display_name, full_name").in("id", [...new Set(rows.map((item) => item.user_id))]);
      setNames(Object.fromEntries((profiles ?? []).map((profile) => [profile.id, profile.display_name ?? profile.full_name ?? "Learnova educator"])));
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const review = async (
    item: Contribution,
    decision: "approved" | "rejected",
    verifiedHours: number,
    verifiedLearners: number,
    verifiedSubject: string,
    verifiedCountries: string[],
    reviewNote: string,
  ) => {
    setWorkingId(item.id);
    const { data, error } = await supabase.rpc("review_volunteer_contribution", {
      _contribution_id: item.id,
      _decision: decision,
      _verified_hours: verifiedHours,
      _verified_learners: verifiedLearners,
      _subject: verifiedSubject,
      _countries: verifiedCountries,
      _review_note: reviewNote || undefined,
    });
    setWorkingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(decision === "approved"
      ? `Contribution verified. ${data ?? 0} impact certificate${data === 1 ? "" : "s"} issued.`
      : "Contribution returned without credit.");
    await load();
  };

  return (
    <section className="space-y-4 border-t border-border/70 pt-7" aria-labelledby="impact-review-title">
      <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /><h2 id="impact-review-title" className="text-base font-semibold">Impact contributions awaiting review</h2><Badge variant="secondary">{items.length}</Badge></div>
      {loading ? <div className="grid min-h-24 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : items.length === 0 ? (
        <p className="rounded-lg border border-border/70 bg-card/50 p-5 text-sm text-muted-foreground">No contributions are waiting for review.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => <ReviewItem key={item.id} item={item} contributorName={names[item.user_id] ?? "Learnova educator"} busy={workingId === item.id} onReview={review} />)}
        </ul>
      )}
    </section>
  );
}

function ReviewItem({
  item,
  contributorName,
  busy,
  onReview,
}: {
  item: Contribution;
  contributorName: string;
  busy: boolean;
  onReview: (item: Contribution, decision: "approved" | "rejected", verifiedHours: number, verifiedLearners: number, subject: string, countries: string[], note: string) => Promise<void>;
}) {
  const [hours, setHours] = useState(String(item.requested_hours));
  const [learners, setLearners] = useState(String(item.claimed_learners));
  const [subject, setSubject] = useState(item.subject);
  const [countries, setCountries] = useState(item.claimed_countries.join(", "));
  const [note, setNote] = useState("");
  const verifiedHours = Number(hours);
  const verifiedLearners = Number(learners);
  const valid = Number.isFinite(verifiedHours) && verifiedHours > 0 && verifiedHours <= Number(item.requested_hours)
    && Number.isInteger(verifiedLearners) && verifiedLearners >= 0 && verifiedLearners <= item.claimed_learners && subject.trim().length > 0;

  return (
    <li className="rounded-lg border border-border/70 bg-card/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-semibold">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{contributorName} · {format(new Date(item.created_at), "MMM d, yyyy")}</p></div>
        <Badge variant="outline" className="capitalize">{item.activity_kind}</Badge>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/90">{item.description}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>Requested: {Number(item.requested_hours).toFixed(2)} hours</span><span>Subject: {item.subject}</span><span>Learners: {item.claimed_learners}</span>{item.related_session_id && <span>Linked completed class</span>}</div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor={`hours-${item.id}`}>Verified hours</Label><Input id={`hours-${item.id}`} type="number" min="0.01" max={item.requested_hours} step="0.01" value={hours} onChange={(event) => setHours(event.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor={`learners-${item.id}`}>Verified learners</Label><Input id={`learners-${item.id}`} type="number" min="0" max={item.claimed_learners} step="1" value={learners} onChange={(event) => setLearners(event.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor={`subject-${item.id}`}>Subject or skill</Label><Input id={`subject-${item.id}`} value={subject} onChange={(event) => setSubject(event.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor={`countries-${item.id}`}>Verified countries</Label><Input id={`countries-${item.id}`} value={countries} onChange={(event) => setCountries(event.target.value)} placeholder="Comma-separated" /></div>
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-4"><Label htmlFor={`note-${item.id}`}>Review note</Label><Textarea id={`note-${item.id}`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="Optional feedback or verification notes" /></div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => void onReview(item, "rejected", 0, 0, subject.trim() || item.subject, [], note.trim())}><X className="h-4 w-4" /> Reject</Button>
        <Button type="button" disabled={busy || !valid} onClick={() => void onReview(item, "approved", verifiedHours, verifiedLearners, subject.trim(), countries.split(/[\n,]/).map((country) => country.trim()).filter(Boolean), note.trim())}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve and verify</Button>
      </div>
    </li>
  );
}