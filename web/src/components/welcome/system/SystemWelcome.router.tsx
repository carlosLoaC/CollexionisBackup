'use client';

import SystemAchievementsWelcome from './SystemAchievements.welcome';
import SystemAuditWelcome from './SystemAudit.welcome';
import SystemCollectionsWelcome from './SystemCollections.welcome';
import SystemHealthWelcome from './SystemHealth.welcome';
import SystemHomeWelcome from './SystemHome.welcome';
import SystemItemsWelcome from './SystemItems.welcome';
import SystemMetricsWelcome from './SystemMetrics.welcome';
import SystemPermissionsWelcome from './SystemPermissions.welcome';
import SystemReportsWelcome from './SystemReports.welcome';
import SystemRolesWelcome from './SystemRoles.welcome';
import SystemTransactionsWelcome from './SystemTransactions.welcome';
import SystemUsersWelcome from './SystemUsers.welcome';
import SystemVotationsWelcome from './SystemVotations.welcome';

type Props = { pathname: string };

export default function SystemWelcomeRouter({ pathname }: Props) {
	const normalized = pathname.toLowerCase();

	if (normalized.endsWith('/system')) return <SystemHomeWelcome />;
	if (normalized.endsWith('/system/achievements')) return <SystemAchievementsWelcome />;
	if (normalized.endsWith('/system/audit')) return <SystemAuditWelcome />;
	if (normalized.endsWith('/system/collections')) return <SystemCollectionsWelcome />;
	if (normalized.endsWith('/system/health')) return <SystemHealthWelcome />;
	if (normalized.endsWith('/system/items')) return <SystemItemsWelcome />;
	if (normalized.endsWith('/system/metrics')) return <SystemMetricsWelcome />;
	if (normalized.endsWith('/system/permissions')) return <SystemPermissionsWelcome />;
	if (normalized.endsWith('/system/reports')) return <SystemReportsWelcome />;
	if (normalized.endsWith('/system/roles')) return <SystemRolesWelcome />;
	if (normalized.endsWith('/system/transactions')) return <SystemTransactionsWelcome />;
	if (normalized.endsWith('/system/users')) return <SystemUsersWelcome />;
	if (normalized.endsWith('/system/votations')) return <SystemVotationsWelcome />;

	return <SystemHomeWelcome />;
}
