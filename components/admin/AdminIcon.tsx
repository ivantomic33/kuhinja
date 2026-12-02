import {
  Activity,
  ArrowRight,
  BarChart3,
  Ban,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  CreditCard,
  Crown,
  Download,
  Eye,
  FileText,
  Info,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  Menu,
  Search,
  Shield,
  Sparkles,
  TriangleAlert,
  UserPlus,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";

/** Icons used by the admin mockup (tp.js / admin.js are Lucide paths). */
const ICONS = {
  arrow: ArrowRight,
  ban: Ban,
  bell: Bell,
  calendar: Calendar,
  card: CreditCard,
  chart: BarChart3,
  check: Check,
  chevronR: ChevronRight,
  crown: Crown,
  dash: LayoutDashboard,
  download: Download,
  eye: Eye,
  file: FileText,
  info: Info,
  key: KeyRound,
  lock: Lock,
  mail: Mail,
  menu: Menu,
  pulse: Activity,
  search: Search,
  shield: Shield,
  sparkle: Sparkles,
  alert: TriangleAlert,
  userplus: UserPlus,
  users: Users,
  wrench: Wrench,
  x: X,
} satisfies Record<string, LucideIcon>;

export type AdminIconName = keyof typeof ICONS;

export function AdminIcon({ name, className = "" }: { name: AdminIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={`ico ${className}`.trim()} aria-hidden="true" strokeWidth={2} />;
}

export function AdminLogo() {
  return (
    <>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="8" fill="#0B0B0E" />
        <rect x="2" y="2" width="32" height="32" rx="7.5" fill="#FF6B35" />
        <path
          d="M16.5 12.1V10a1.5 1.5 0 0 1 3 0v2.1A10 10 0 0 1 28 22H8a10 10 0 0 1 8.5-9.9Z M7.5 24h21a1.25 1.25 0 0 1 0 2.5h-21a1.25 1.25 0 0 1 0-2.5Z"
          fill="#0B0B0E"
        />
      </svg>
      TreuPlate
    </>
  );
}
