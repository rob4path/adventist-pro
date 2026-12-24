import { platform, type ProposalData } from "../shared/proposals";

const cms = "adventistpro-cms.techandfriends.ro";

export function proposalMessage(
  to: string,
  id: number,
  proposal: ProposalData,
  base = "https://" + cms,
): EmailMessageBuilder {
  const subject = "Adventist Pro · Propunere nouă #" + id;
  const url = base + "/admin/proposals/" + id + "/";
  const kind = proposal.kind === "submit" ? "Proiect propriu" : "Recomandare";
  const platforms = [...new Set(proposal.links.map(platform))].join(" · ");
  // Keep the submitter's private contact, free-form description and external links in the CMS.
  const title = proposal.title
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const safeTitle = title
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const text = [
    subject,
    kind + " · " + platforms,
    "Proiect propus — " + title,
    "",
    "Deschide propunerea în panoul de administrare pentru a o verifica.",
    url,
  ].join("\n");
  const html = `<!doctype html><html lang="ro"><body style="font:16px/1.5 Arial,sans-serif;color:#14282d">
    <div style="max-width:520px;margin:auto;padding:24px;border:1px solid #d5e5e3;border-radius:16px">
    <strong style="color:#006b70">adventist.pro</strong>
    <p>Propunere nouă #${id} · ${kind}</p>
    <h2 style="margin:8px 0;overflow-wrap:anywhere">${safeTitle}</h2>
    <p style="color:#485f64">${platforms}</p>
    <p><a style="display:inline-block;padding:12px 18px;border-radius:10px;background:#006b70;color:white;text-decoration:none" href="${url}">Verifică propunerea</a></p>
    <small>Deschide panoul cu un cont care are acces la propuneri.</small>
    </div></body></html>`;
  return {
    from: { name: "Adventist Pro", email: "notificari@" + cms },
    to,
    subject,
    text,
    html,
  };
}

export async function notifyProposal(
  mail: SendEmail,
  to: string,
  id: number,
  data: ProposalData,
  base?: string,
) {
  try {
    await mail.send(proposalMessage(to, id, data, base));
  } catch (error) {
    // Delivery must never change the submission response or disclose the recipient.
    const code =
      error instanceof Error
        ? error.message.match(/\bE_[A-Z_]+\b/)?.[0]
        : undefined;
    console.error("proposal_email_failed", id, code ?? "unknown");
  }
}
