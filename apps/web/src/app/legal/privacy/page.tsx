import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Fragment } from 'react';

import { LegalLayout } from '@/components/legal/legal-layout';
import {
  aroundWord,
  openingDay,
  PRIVACY,
  PRIVACY_BACKUPS,
  PRIVACY_DELETED_ACCOUNT,
  PRIVACY_ERASURE,
  PRIVACY_SECTION_9,
} from '@/lib/legal/preavis-formation';
import { lireTextesLegaux } from '@/lib/pedagogie/acces-formation';

/**
 * `/legal/privacy` — Politique de confidentialité (RGPD).
 *
 * Server Component. Texte rédigé sur mesure pour Fxmily V1 :
 *  - cohorte privée (formation Eliott, 30 → 100 → milliers)
 *  - aucun tracker tiers, aucun pixel publicitaire (SPEC §16)
 *  - Resend (emails), Hetzner (hosting EU), Cloudflare R2 (médias),
 *    Sentry (monitoring), Anthropic (rapports admin uniquement)
 *
 * Le ton reste authentique (Eliott parle), pas de juridisme robotique. La
 * section "Tes droits RGPD" pointe vers `/account/data` et `/account/delete`,
 * tous deux livrés en Phase A.5/A.6 du même jalon.
 *
 * Closed, this page renders exactly the live text, its 14-day promise of section 8 and the date at its top
 * included; what differs from it shows only once `ouverte_le` has passed, and for good (`lireTextesLegaux`; unreadable,
 * the page fails). Those texts come from `lib/legal/preavis-formation`, the one source of the legal texts, also
 * quoted under the consent screen of a test account: never write them here.
 */

export const metadata: Metadata = {
  title: 'Confidentialité',
  description:
    'Comment Fxmily traite tes données personnelles : finalités, durées de conservation, droits RGPD, sous-traitants.',
};

export default async function PrivacyPolicyPage(): Promise<React.ReactElement> {
  await connection();
  const { ouvert, ouverteLe } = await lireTextesLegaux();
  const [deletedBefore, deletedAfter] = aroundWord(PRIVACY_DELETED_ACCOUNT, '30 jours');
  const [collectsBefore, collectsAfter] = aroundWord(PRIVACY.collects, 'que');
  // The Vimeo line, its name in bold like its neighbours: the rest of the line, once open only.
  const vimeoRest = ouvert ? PRIVACY.vimeo.replace(/^Vimeo/, '') : null;
  return (
    <LegalLayout
      eyebrow="Confidentialité"
      title="Politique de confidentialité"
      lastUpdatedIso={ouvert ? openingDay(ouverteLe) : '2026-06-11'}
      summary={
        <>
          Fxmily est un outil interne de la formation Fxmily, réservé aux membres invités. Ce
          document explique <strong>quelles données on garde, pourquoi, combien de temps</strong>,
          et comment tu peux toutes les récupérer ou tout faire effacer.
        </>
      }
    >
      <h2>1. Qui traite tes données ?</h2>
      <p>
        Le responsable de traitement est <strong>Eliott Pena</strong>, éditeur et utilisateur unique
        de Fxmily, joignable à <a href="mailto:fxeliott@fxmily.fr">fxeliott@fxmily.fr</a>. Voir
        aussi nos <a href="/legal/mentions">mentions légales</a> pour l’hébergeur et l’adresse
        postale.
      </p>

      <h2>2. Quelles données on collecte</h2>
      <p>
        {ouvert ? (
          <>
            {collectsBefore}
            <strong>que</strong>
            {collectsAfter}
          </>
        ) : (
          <>
            Fxmily ne collecte <strong>que</strong> ce qui sert à fonctionner :
          </>
        )}
      </p>
      <ul>
        <li>
          <strong>Identité &amp; compte</strong> : email, prénom, nom, mot de passe (haché en
          argon2id, jamais stocké en clair), fuseau horaire, date d’inscription, dernière connexion.
          Base légale : exécution du contrat (membre / éditeur).
        </li>
        <li>
          <strong>Journal de trades</strong> : paire, direction, session, sizing, R planifié, R
          réalisé, screenshots avant/après que tu uploades volontairement. Base légale : exécution
          du contrat.
        </li>
        <li>
          <strong>Check-ins quotidiens</strong> : humeur, sommeil, discipline, gratitude, intention
          du jour. Base légale : exécution du contrat (suivi comportemental volontaire).
        </li>
        <li>
          <strong>Score comportemental</strong> : snapshots calculés chaque nuit à partir de tes
          trades + check-ins, sur fenêtre glissante 30 jours. Base légale : intérêt légitime
          (mesurer ta progression).
        </li>
        <li>
          <strong>Notifications push</strong> : abonnements WebPush (endpoint, clés publiques P-256,
          user-agent, dernière vue). On ne logge jamais le contenu envoyé. Base légale :
          consentement (toggle activable et désactivable à tout moment).
        </li>
        <li>
          <strong>Logs d’audit</strong> : actions sensibles (login, création de trade, export de
          données…) avec un hash SHA-256 salé de ton IP (jamais l’IP en clair) et un user-agent
          tronqué à 512 caractères. Base légale : intérêt légitime (sécurité).
        </li>
        {ouvert && (
          <li>
            <strong>{PRIVACY.dataItemLabel}</strong> : {PRIVACY.dataItemText}
          </li>
        )}
      </ul>

      <p>
        Fxmily <strong>n’utilise aucun tracker tiers</strong> : pas de Google Analytics, pas de Meta
        Pixel, pas de cookies publicitaires, pas de fingerprint. Un bandeau le rappelle sur les
        pages publiques ; une fois connecté, cette page reste la référence, accessible depuis le
        pied de page de chaque écran.
      </p>
      {ouvert && <p>{PRIVACY.vimeoNotice}</p>}

      <h2>3. Pourquoi ces données</h2>
      <p>
        {ouvert ? PRIVACY.purposesCount : 'Trois finalités'}, et c’est tout : (1) faire fonctionner
        le compte (auth, journal, check-ins), (2) calculer ton score comportemental et te le
        restituer dans le dashboard, (3) générer un rapport hebdomadaire que{' '}
        <strong>seul Eliott</strong> reçoit, pour mieux t’accompagner en formation
        {ouvert ? `, ${PRIVACY.purpose4}` : ''}. Aucune donnée n’est utilisée pour de la publicité,
        de la revente, ou de l’entraînement de modèle d’IA tiers.
      </p>

      <h2>4. Combien de temps on les garde</h2>
      <ul>
        <li>
          <strong>Compte actif</strong> : toutes les données ci-dessus,{' '}
          {ouvert ? PRIVACY.retention : 'tant que tu es membre'}.
        </li>
        <li>
          <strong>Compte supprimé</strong> :{' '}
          {ouvert ? (
            <>
              {deletedBefore}
              <strong>30 jours</strong>
              {deletedAfter}
            </>
          ) : (
            <>
              soft-delete immédiat (PII scrubbée, login bloqué), puis purge définitive sous{' '}
              <strong>30 jours</strong>. Tu peux annuler ta suppression dans les 24h via un lien
              email.
            </>
          )}
        </li>
        <li>
          <strong>Logs d’audit</strong> : 12 mois maximum (rétention sécurité, hashs IP non
          réversibles).
        </li>
        <li>
          <strong>Sauvegardes Postgres chiffrées</strong> :{' '}
          {ouvert
            ? PRIVACY_BACKUPS
            : '30 jours en R2 cross-région. Une demande d’effacement RGPD purge les sauvegardes au prochain cycle (≤ 30 jours).'}
        </li>
        <li>
          <strong>Abonnements push inactifs</strong> : purgés automatiquement après 90 jours sans
          dispatch réussi.
        </li>
      </ul>

      <h2>5. Sous-traitants (article 28 RGPD)</h2>
      <ul>
        <li>
          <strong>Hetzner Online GmbH</strong> (Allemagne, UE) : hébergement applicatif et base de
          données. Données stockées chiffrées au repos.
        </li>
        <li>
          <strong>Cloudflare, Inc.</strong> : DNS et stockage médias R2 (chiffré au repos). Pas de
          Cloudflare Analytics activé.
        </li>
        <li>
          <strong>Resend, Inc.</strong> (États-Unis, clauses contractuelles types) : envoi d’emails
          transactionnels (invitation, digest hebdo). Aucun email marketing.
        </li>
        <li>
          <strong>Sentry, Inc.</strong> (États-Unis, clauses contractuelles types) : collecte
          d’erreurs serveur (stack trace + user-agent + URL anonymisée). Pas de session replay, pas
          de PII utilisateur dans les payloads (configuration côté code).
        </li>
        <li>
          <strong>Anthropic PBC</strong> (États-Unis, clauses contractuelles types) : modèle Claude
          Opus 4.8 (<code>claude-opus-4-8</code>) utilisé pour générer le rapport hebdo (Eliott
          uniquement), le débrief mensuel, le calendrier d’organisation et l’analyse unique de ton
          questionnaire d’entrée (profil membre, données pseudonymisées) (voir{' '}
          <a href="/legal/ai-disclosure">Transparence IA</a>). Anthropic indique ne pas utiliser ces
          contenus pour ré-entraîner ses modèles, détail et mises à jour sur la page{' '}
          <a href="/legal/ai-disclosure">Transparence IA</a>.
        </li>
        {vimeoRest !== null && (
          <li>
            <strong>Vimeo</strong>
            {vimeoRest}
          </li>
        )}
      </ul>

      <h2>6. Tes droits RGPD</h2>
      <p>
        Tu disposes des droits d’
        <strong>accès, rectification, effacement, limitation, portabilité, opposition</strong>, et
        tu peux retirer ton consentement à tout moment :
      </p>
      <ul>
        <li>
          <strong>Accès &amp; portabilité</strong> : exporte 100 % de tes données au format JSON
          depuis <a href="/account/data">/account/data</a>. Le fichier inclut compte, trades,
          check-ins, scores, fiches Mark Douglas reçues, abonnements push, logs
          {ouvert ? ` ${PRIVACY.exportItem}` : ''}.
        </li>
        <li>
          <strong>Effacement</strong> : tu peux supprimer ton compte depuis{' '}
          <a href="/account/delete">/account/delete</a>.{' '}
          {ouvert
            ? PRIVACY_ERASURE
            : 'Soft-delete immédiat, hard-delete sous 30 jours, fenêtre d’annulation 24h par email.'}
        </li>
        <li>
          <strong>{ouvert ? PRIVACY.rightsTitle : 'Rectification & opposition'}</strong> : par email
          à <a href="mailto:fxeliott@fxmily.fr">fxeliott@fxmily.fr</a>, réponse sous 30 jours
          (article 12 RGPD).
        </li>
        <li>
          <strong>Réclamation</strong> : si tu estimes que tes droits ne sont pas respectés, tu peux
          saisir la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a> (autorité française de
          contrôle).
        </li>
      </ul>

      <h2>7. Sécurité</h2>
      <p>
        Mots de passe hachés en argon2id, secrets jamais committés en clair, transport TLS 1.3 forcé
        via Caddy + HSTS preload, tokens d’invitation hashés en SHA-256, IPs des logs d’audit
        hashées avec un sel propriétaire. Sauvegardes chiffrées GPG AES-256 avant upload R2.{' '}
        {ouvert
          ? PRIVACY.noCard
          : 'Aucune carte bancaire n’est stockée par Fxmily V1 (formation hors-app).'}
      </p>

      <h2>8. Modifications</h2>
      <p>
        {ouvert
          ? PRIVACY.s8Notice
          : 'Toute évolution matérielle de cette politique est annoncée par email aux membres actifs avec un préavis de 14 jours minimum.'}{' '}
        La date de dernière mise à jour figure en haut de ce document.
      </p>

      {/* Section 9 shows only once the formation opens (phase 14, AV-230). */}
      {ouvert && (
        <>
          <h2 id="formation">9. {PRIVACY.section9Title}</h2>
          {PRIVACY_SECTION_9.map((block) => (
            <Fragment key={block.lead}>
              <p>
                <strong>{block.lead}</strong> {block.text}
              </p>
              {block.items ? (
                <ul>
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {block.after ? <p>{block.after}</p> : null}
            </Fragment>
          ))}
        </>
      )}
    </LegalLayout>
  );
}
