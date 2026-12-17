import {
  BookOpen,
  Brain,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clapperboard,
  FileBarChart,
  Gauge,
  GraduationCap,
  HeartPulse,
  History,
  Inbox,
  LayoutDashboard,
  Library,
  LineChart,
  ListChecks,
  type LucideIcon,
  Network,
  ScanSearch,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  UserCircle,
  UserPlus,
  Users,
  Waves,
} from 'lucide-react';

/**
 * Information architecture for the authenticated app shell (AppShell).
 *
 * V2 refonte J2 — la nav s'organise autour des 4 INTENTIONS DE GUIDAGE plutôt
 * que par type technique : « Ma progression » (où j'en suis / où je vais /
 * objectifs / patterns), « Au quotidien » (les gestes du jour), « Mental &
 * vérité », « Suivi & orga ». Le dashboard redevient un hub d'action épuré ; les
 * surfaces analytiques rétrospectives vivent sous « Ma progression »
 * (/progression, /patterns). La nav expose 33 destinations ; l'app en compte 93
 * (`find src/app -name page.tsx | wc -l`) — l'écart, ce sont les sous-écrans
 * atteints depuis leur parent (wizards, détails, `[id]`), délibérément absents
 * de la barre. Le guide, lui, doit les couvrir TOUS : c'est `guide-catalog.ts`
 * (+ son test qui parcourt l'arbre de routes réel) qui en répond, pas ce fichier.
 *
 * Surlignage actif via `isNavItemActive()` (exact, ou préfixe de segment).
 */

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Admin-only — masqué pour les membres. */
  admin?: boolean;
}

export interface NavGroup {
  /** Libellé de groupe (colonne desktop + Menu du téléphone). `null` = pas d'entête. */
  label: string | null;
  items: NavItem[];
  admin?: boolean;
}

/** Groupes pour la colonne desktop + le Menu du téléphone. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [{ href: '/dashboard', label: 'Accueil', icon: LayoutDashboard }],
  },
  {
    label: 'Ma progression',
    items: [
      { href: '/progression', label: 'Où j’en suis', icon: Gauge },
      { href: '/classement', label: 'Classement', icon: Trophy },
      { href: '/objectifs', label: 'Mes objectifs', icon: Target },
      { href: '/patterns', label: 'Patterns', icon: Network },
    ],
  },
  {
    label: 'Au quotidien',
    items: [
      { href: '/checkin', label: 'Check-in', icon: ClipboardCheck },
      { href: '/checkin/history', label: 'Historique', icon: History },
      { href: '/pre-trade/new', label: 'Pré-trade', icon: ShieldCheck },
      { href: '/track', label: 'Habitudes', icon: Waves },
      { href: '/journal', label: 'Journal', icon: BookOpen },
    ],
  },
  {
    label: 'Mental & vérité',
    items: [
      { href: '/mindset', label: 'Mindset', icon: Brain },
      { href: '/reflect', label: 'Réflexion', icon: Sparkles },
      { href: '/verification', label: 'Vérification', icon: ScanSearch },
      { href: '/library', label: 'Bibliothèque', icon: Library },
    ],
  },
  {
    label: 'Suivi & orga',
    items: [
      { href: '/review', label: 'Revue hebdo', icon: LineChart },
      { href: '/debrief-mensuel', label: 'Débrief mensuel', icon: CalendarRange },
      { href: '/training', label: 'Entraînement', icon: GraduationCap },
      { href: '/calendrier', label: 'Calendrier', icon: CalendarDays },
      { href: '/reunions', label: 'Réunions', icon: Users },
      { href: '/seances', label: 'Séances', icon: Clapperboard },
    ],
  },
  {
    label: 'Compte',
    items: [
      { href: '/profile', label: 'Profil', icon: UserCircle },
      { href: '/guide', label: 'Guide', icon: BookOpen },
      { href: '/account', label: 'Compte', icon: Settings },
    ],
  },
  {
    label: 'Admin',
    admin: true,
    items: [
      { href: '/admin/members', label: 'Membres', icon: Users, admin: true },
      { href: '/admin/a-traiter', label: 'À traiter', icon: ListChecks, admin: true },
      { href: '/admin/access-requests', label: 'Demandes', icon: Inbox, admin: true },
      { href: '/admin/invite', label: 'Inviter', icon: UserPlus, admin: true },
      { href: '/admin/cards', label: 'Fiches Douglas', icon: Library, admin: true },
      { href: '/admin/reunions', label: 'Réunions', icon: CalendarRange, admin: true },
      { href: '/admin/seances', label: 'Séances', icon: Clapperboard, admin: true },
      { href: '/admin/reports', label: 'Rapports', icon: FileBarChart, admin: true },
      { href: '/admin/health', label: 'Santé métier', icon: HeartPulse, admin: true },
      { href: '/admin/system', label: 'Système', icon: Settings, admin: true },
    ],
  },
];

/**
 * Les 4 onglets de la bottom-nav mobile (+ « Menu » rendu par l'AppShell = 5e
 * colonne). « Progression » est promue first-class sur mobile (intention #1).
 */
export const BOTTOM_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Accueil', icon: LayoutDashboard },
  { href: '/checkin', label: 'Check-in', icon: ClipboardCheck },
  { href: '/journal', label: 'Journal', icon: BookOpen },
  { href: '/progression', label: 'Progression', icon: Gauge },
];

/**
 * La barre du bas. Sans la formation : `BOTTOM_NAV` tel quel. Avec : la formation
 * prend la place du milieu, « Progression » quitte la barre (elle reste dans le
 * Menu, groupe « Ma progression ») ; Accueil, Check-in et Journal ne bougent pas.
 * L3-bis (MINEUR 6): the tab comes from the server through the AppShell props (its href and its
 * label), only when the one access rule permits it: no formation route in this shared client file.
 */
export function barreDuBas(onglet: NavItem | null): NavItem[] {
  if (!onglet) return BOTTOM_NAV;
  const sans = BOTTOM_NAV.filter((i) => i.href !== '/progression');
  return [...sans.slice(0, 2), onglet, ...sans.slice(2)];
}

/**
 * Toutes les destinations de nav (groupes sidebar + bottom-nav), aplaties une
 * fois. Sert à départager deux items dont l'un préfixe l'autre (`/checkin` vs
 * `/checkin/history`) : sur un sous-chemin, seul le plus spécifique s'allume.
 */
const ALL_NAV_HREFS: string[] = [
  ...NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href)),
  ...BOTTOM_NAV.map((i) => i.href),
];

/**
 * Un item est actif si le chemin courant l'égale, OU en est un sous-chemin de
 * segment (`/journal` actif sur `/journal/123`), MAIS `/dashboard` reste exact
 * pour ne pas s'allumer partout. Évite le piège substring (`/track` vs
 * `/tracking`) en exigeant une frontière `/`.
 *
 * Le plus spécifique gagne : un match par préfixe (`/checkin` sur
 * `/checkin/history`) est neutralisé si une autre entrée de nav, plus profonde,
 * matche aussi le chemin (ici `/checkin/history` exact) — un seul item allumé.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === '/dashboard') return false;
  if (!pathname.startsWith(`${href}/`)) return false;
  const supersededByDeeper = ALL_NAV_HREFS.some(
    (other) =>
      other.length > href.length &&
      other.startsWith(`${href}/`) &&
      (pathname === other || pathname.startsWith(`${other}/`)),
  );
  return !supersededByDeeper;
}
