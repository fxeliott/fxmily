import { Body, Container, Head, Hr, Html, Preview, Section, Text } from '@react-email/components';

import {
  PREAVIS2_DETAIL_INTRO,
  PREAVIS2_SIGNATURE,
  PREAVIS2_SUBJECT,
  preavis2Body,
  preavis2DetailText,
  preavis2Greeting,
  preavis2Preview,
  quotedLines,
} from '@/lib/email/preavis-2-texts';
import {
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_FIN,
  DETAIL_DES_TEXTES_TITRE,
  type BlocDuTexte,
} from '@/lib/legal/preavis-formation';

export interface FormationNoticeEmailProps {
  firstName: string | null;
  /** Earliest opening day of module 1, already written out (e.g. « 22 décembre 2026 »). */
  dateAuPlusTot: string;
  /** Account created after the wave started: its variant has no approved words yet, so this e-mail refuses it. */
  arriveApres?: boolean;
}

/**
 * The second notice of the formation: the approved body, the signature, a rule, then the exact detail
 * of what changes in the three legal pages, made from `DETAIL_DES_TEXTES`, never typed again. Nothing here sends.
 * Email-safe inline hex colours, the same as `invitation.tsx`.
 */
export const FORMATION_NOTICE_SUBJECT = PREAVIS2_SUBJECT;

function refuseArrival(arriveApres: boolean) {
  if (arriveApres) throw new Error('the arrival variant awaits its approved words');
}

function QuotedBlocks({ blocks }: { blocks: readonly BlocDuTexte[] }) {
  const out: React.ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length === 0) return;
    out.push(
      <ul key={`ul-${out.length}`} style={list}>
        {items.map((item) => (
          <li key={item} style={listItem}>
            {item}
          </li>
        ))}
      </ul>,
    );
    items = [];
  };
  for (const line of quotedLines(blocks)) {
    if (line.item) {
      items.push(line.text);
      continue;
    }
    flush();
    out.push(
      <Text key={`p-${out.length}`} style={detailText}>
        {line.lead ? <strong style={strong}>{line.lead}</strong> : null}
        {line.lead ? ' ' : null}
        {line.text}
      </Text>,
    );
  }
  flush();
  return <>{out}</>;
}

export function FormationNoticeEmail({
  firstName,
  dateAuPlusTot,
  arriveApres = false,
}: FormationNoticeEmailProps) {
  refuseArrival(arriveApres);
  return (
    <Html lang="fr">
      <Head>
        <title>{PREAVIS2_SUBJECT}</title>
      </Head>
      <Preview>{preavis2Preview(dateAuPlusTot)}</Preview>
      <Body style={body}>
        <Container style={container}>
          {/* Brand mark, as in the other e-mails of the app */}
          <Section style={brand}>
            <span style={logoBadge}>F</span>
            <span style={brandName}>Fxmily</span>
          </Section>

          <Text style={paragraph}>{preavis2Greeting(firstName)}</Text>
          {preavis2Body(dateAuPlusTot).map((p) => (
            <Text key={p} style={paragraph}>
              {p}
            </Text>
          ))}
          <Text style={signature}>{PREAVIS2_SIGNATURE}</Text>

          <Hr style={hr} />

          <Text style={detailTitle}>{DETAIL_DES_TEXTES_TITRE}</Text>
          <Text style={detailText}>{PREAVIS2_DETAIL_INTRO}</Text>
          {DETAIL_DES_TEXTES.map((page) => (
            <Section key={page.title} style={pageSection}>
              <Text style={pageTitle}>{page.title}</Text>
              {page.sections.map((s) => (
                <Section key={s.title}>
                  <Text style={detailText}>
                    <strong style={strong}>{s.title}</strong>
                    {s.text ? ` : ${s.text}` : null}
                  </Text>
                  {s.blocks ? <QuotedBlocks blocks={s.blocks} /> : null}
                </Section>
              ))}
            </Section>
          ))}
          <Text style={detailText}>{DETAIL_DES_TEXTES_FIN}</Text>
        </Container>
      </Body>
    </Html>
  );
}

FormationNoticeEmail.PreviewProps = {
  firstName: 'Prénom',
  dateAuPlusTot: '22 décembre 2026',
} satisfies FormationNoticeEmailProps;

export default FormationNoticeEmail;

/** Plain-text version, same words, for the `text` part of the message. */
export function formationNoticeText({
  firstName,
  dateAuPlusTot,
  arriveApres = false,
}: FormationNoticeEmailProps): string {
  refuseArrival(arriveApres);
  const out: string[] = [preavis2Greeting(firstName), ''];
  for (const p of preavis2Body(dateAuPlusTot)) out.push(p, '');
  out.push(PREAVIS2_SIGNATURE, '', '---', '', DETAIL_DES_TEXTES_TITRE, '', preavis2DetailText());
  return out.join('\n');
}

// ============================================================
// STYLES (email-safe inline hex, the palette of invitation.tsx)
// ============================================================

const body: React.CSSProperties = {
  backgroundColor: '#07090f', // --bg
  color: '#ecedf2', // --t-1
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif',
  margin: 0,
  padding: '32px 16px',
};

const container: React.CSSProperties = {
  backgroundColor: '#0f131c', // --bg-1
  borderRadius: 16,
  padding: '32px 28px',
  maxWidth: 520,
  margin: '0 auto',
  border: '1px solid rgba(120, 128, 150, 0.14)', // --b-default
};

const brand: React.CSSProperties = { marginBottom: 24 };

const logoBadge: React.CSSProperties = {
  display: 'inline-block',
  width: 24,
  height: 24,
  lineHeight: '24px',
  textAlign: 'center',
  borderRadius: 6,
  border: '1px solid rgba(59, 130, 246, 0.42)', // --b-acc
  backgroundColor: 'rgba(59, 130, 246, 0.14)', // --acc-dim
  color: '#3b82f6', // --acc
  fontWeight: 700,
  fontSize: 12,
  marginRight: 10,
  verticalAlign: 'middle',
};

const brandName: React.CSSProperties = {
  fontWeight: 600,
  fontSize: 15,
  letterSpacing: '-0.01em',
  color: '#ecedf2',
  verticalAlign: 'middle',
};

const paragraph: React.CSSProperties = {
  color: '#b8bdc9', // --t-2
  fontSize: 15,
  lineHeight: '23px',
  margin: '0 0 14px 0',
};

const strong: React.CSSProperties = { color: '#ecedf2', fontWeight: 600 };

const signature: React.CSSProperties = {
  ...paragraph,
  color: '#ecedf2',
  fontWeight: 600,
  margin: '20px 0 0 0',
};

const hr: React.CSSProperties = {
  borderColor: 'rgba(120, 128, 150, 0.14)', // --b-default
  margin: '28px 0 20px 0',
};

const detailTitle: React.CSSProperties = {
  color: '#ecedf2',
  fontSize: 16,
  fontWeight: 700,
  lineHeight: '22px',
  margin: '0 0 8px 0',
};

const detailText: React.CSSProperties = {
  color: '#b8bdc9',
  fontSize: 13,
  lineHeight: '20px',
  margin: '0 0 10px 0',
};

const pageSection: React.CSSProperties = { marginTop: 18 };

const pageTitle: React.CSSProperties = {
  color: '#3b82f6', // --acc
  fontSize: 14,
  fontWeight: 700,
  margin: '0 0 6px 0',
};

const list: React.CSSProperties = { margin: '0 0 10px 0', paddingLeft: 20 };

const listItem: React.CSSProperties = {
  color: '#b8bdc9',
  fontSize: 13,
  lineHeight: '20px',
  marginBottom: 4,
};
