import { BarChart3, GraduationCap, LayoutDashboard } from 'lucide-react';

/** Shared nav labels, icons and URL paths (sidebar and address bar stay in sync). */
export const SIS_NAV = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard, path: 'dashboard' },
  curriculum: { label: 'Browse Grades', icon: GraduationCap, path: 'browse-grades' },
  moodle: { label: 'Grade Reports', icon: BarChart3, path: 'grade-reports' },
};

export const PATH_TO_TAB = Object.fromEntries(
  Object.entries(SIS_NAV).map(([id, nav]) => [nav.path, id])
);

/** Old bookmarked URLs and their current paths. */
export const LEGACY_ROUTE_REDIRECT = {
  curriculum: `/${SIS_NAV.curriculum.path}`,
  moodle: `/${SIS_NAV.moodle.path}`,
};
