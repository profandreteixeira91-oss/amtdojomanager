import type { ComponentType } from "react";
import {
  Award,
  CalendarDays,
  ClipboardList,
  FileBadge,
  Layers,
  LayoutDashboard,
  Megaphone,
  QrCode,
  Store,
  Tag,
  Trophy,
  Users,
} from "lucide-react";

import type { StaffIcon } from "@/lib/dojo/staff-modules";

/** Ícones dos módulos do Portal da Equipe (usados no portal e no editor de permissões do dono). */
export const STAFF_ICONS: Record<StaffIcon, ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  students: Users,
  schedule: CalendarDays,
  checkin: QrCode,
  graduations: Award,
  evaluations: ClipboardList,
  announcements: Megaphone,
  competitions: Trophy,
  belts: Layers,
  certificates: FileBadge,
  store: Store,
  sales: Tag,
};
