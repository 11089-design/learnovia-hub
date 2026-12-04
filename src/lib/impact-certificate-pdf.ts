import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import type { Database } from "@/integrations/supabase/types";

type Certificate = Database["public"]["Tables"]["impact_certificates"]["Row"];

function safeText(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/\s+/g, " ").trim();
}

export async function makeImpactCertificatePdf(certificate: Certificate, verificationUrl: string) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const script = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const ink = rgb(0.12, 0.16, 0.25);
  const muted = rgb(0.36, 0.4, 0.48);
  const accent = rgb(0.34, 0.31, 0.68);
  const pale = rgb(0.94, 0.94, 0.99);

  page.drawRectangle({ x: 26, y: 26, width: 790, height: 543, borderColor: accent, borderWidth: 2 });
  page.drawRectangle({ x: 36, y: 36, width: 770, height: 523, borderColor: pale, borderWidth: 5 });
  page.drawText("LEARNOVA", { x: 62, y: 514, size: 15, font: bold, color: accent });
  page.drawText("RECOGNITION OF COMMUNITY LEARNING", { x: 62, y: 493, size: 8, font: regular, color: muted });
  page.drawText("CERTIFICATE OF IMPACT", { x: 62, y: 446, size: 11, font: bold, color: muted });

  const title = safeText(certificate.certificate_title).toUpperCase();
  const titleSize = title.length > 39 ? 22 : 27;
  page.drawText(title, { x: 62, y: 405, size: titleSize, font: bold, color: ink });
  page.drawText(`Awarded to ${safeText(certificate.display_name)}`, { x: 62, y: 367, size: 17, font: regular, color: ink });
  page.drawText(`${safeText(certificate.level_title)} · Level ${certificate.milestone_hours === 5 ? "1" : certificate.milestone_hours === 15 ? "2" : certificate.milestone_hours === 30 ? "3" : certificate.milestone_hours === 50 ? "4" : certificate.milestone_hours === 100 ? "5" : "6"}`, { x: 62, y: 343, size: 11, font: bold, color: accent });
  page.drawText(`For ${Number(certificate.verified_hours).toFixed(2).replace(/\.00$/, "")} verified volunteer hours`, { x: 62, y: 309, size: 12, font: regular, color: ink });

  const period = certificate.contribution_start && certificate.contribution_end
    ? `${certificate.contribution_start} to ${certificate.contribution_end}`
    : certificate.contribution_start ?? certificate.contribution_end ?? "Verified Learnova contributions";
  page.drawText(`Contribution period: ${safeText(period)}`, { x: 62, y: 284, size: 9, font: regular, color: muted });
  const subjects = certificate.subjects.length ? certificate.subjects.join(", ") : "Community learning";
  page.drawText(`Subjects and skills: ${safeText(subjects).slice(0, 100)}`, { x: 62, y: 264, size: 9, font: regular, color: muted });
  page.drawText(`Learners supported: ${certificate.learners_supported}`, { x: 62, y: 244, size: 9, font: regular, color: muted });

  page.drawLine({ start: { x: 62, y: 204 }, end: { x: 380, y: 204 }, thickness: 0.8, color: pale });
  page.drawText("K Niharikaa", { x: 62, y: 178, size: 20, font: script, color: accent });
  page.drawText("Founder, Learnova", { x: 62, y: 159, size: 9, font: regular, color: muted });
  page.drawText("Learnova Volunteer Impact Recognition", { x: 62, y: 82, size: 9, font: bold, color: ink });
  page.drawText("A Learnova award; not an official school-service record.", { x: 62, y: 65, size: 8, font: regular, color: muted });

  const qrData = await QRCode.toDataURL(verificationUrl, { errorCorrectionLevel: "M", margin: 1, width: 280 });
  const qrImage = await pdf.embedPng(qrData);
  page.drawImage(qrImage, { x: 677, y: 86, width: 98, height: 98 });
  page.drawText("SCAN TO VERIFY", { x: 683, y: 72, size: 8, font: bold, color: accent });
  page.drawText(`Certificate ID: ${certificate.verification_code}`, { x: 483, y: 47, size: 7, font: regular, color: muted });

  return pdf.save();
}

export function downloadPdf(bytes: Uint8Array, filename: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}