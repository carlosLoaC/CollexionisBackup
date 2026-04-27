'use client';

import { profileApi } from '@collexionis/lib/api';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

type UnknownRecord = Record<string, unknown>;

// Local types (avoid circular imports)
type ActorStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
type Role = 'COLLECTOR' | 'SELLER' | 'COMMERCE' | 'COMPANY' | 'SYSTEM';

interface Profile {
	id: string;
	authUserId: string;
	username: string | null;
	displayName: string | null;
	avatarUrl: string | null;
	bio: string | null;
	countryCode: string | null;
	xp: string;
	level: number;
	createdAt: string;
	updatedAt: string;
	actor?: {
		id: string;
		role: Role;
		status: ActorStatus;
		reputationScore: string;
		trustLevel: number;
	};
	userSettings?: {
		id: string;
		notificationsEnabled: boolean;
		visibility: string;
		language: string;
		theme: string;
	};
}

interface ProfilesResponse {
	items: Profile[];
	total: number;
	page: number;
	limit: number;
	totalPages: number;
}

export default function SystemUsersPage() {
	const [data, setData] = useState<ProfilesResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const [page, setPage] = useState(1);
	const [limit] = useState(50);
	const [roleFilter, setRoleFilter] = useState<string>('');
	const [statusFilter, setStatusFilter] = useState<string>('');
	const [search, setSearch] = useState('');
	const [searchInput, setSearchInput] = useState('');
	const [busyProfileId, setBusyProfileId] = useState<string | null>(null);

	const loadData = useCallback(
		async (mode: 'initial' | 'refresh' = 'refresh') => {
			try {
				if (mode === 'refresh') setLoading(true);

				const result = await profileApi.getAdminProfiles({
					page,
					limit,
					role: roleFilter || undefined,
					status: statusFilter || undefined,
					search: search || undefined,
				});

				setData({
					items: (Array.isArray(result.items) ? result.items : []).map((entry) => {
						const actor = (entry.actor && typeof entry.actor === 'object') ? (entry.actor as UnknownRecord) : null;
						return {
							id: String(entry.id || ''),
							authUserId: typeof entry.authUserId === 'string' ? entry.authUserId : '',
							username: typeof entry.username === 'string' ? entry.username : null,
							displayName: typeof entry.displayName === 'string' ? entry.displayName : null,
							avatarUrl: typeof entry.avatarUrl === 'string' ? entry.avatarUrl : null,
							bio: typeof entry.bio === 'string' ? entry.bio : null,
							countryCode: typeof entry.countryCode === 'string' ? entry.countryCode : null,
							xp: String(entry.xp || '0'),
							level: Number(entry.level || 1),
							createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date(0).toISOString(),
							updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date(0).toISOString(),
							actor: {
								id: typeof actor?.id === 'string' ? actor.id : '',
								role: (typeof actor?.role === 'string' ? actor.role : entry.role || 'COLLECTOR') as Role,
								status: (typeof actor?.status === 'string' ? actor.status : entry.status || 'PENDING') as ActorStatus,
								reputationScore: typeof actor?.reputationScore === 'string' ? actor.reputationScore : '0',
								trustLevel: Number(actor?.trustLevel || 1),
							},
							userSettings: {
								id: typeof entry.userSettingsId === 'string' ? entry.userSettingsId : '',
								notificationsEnabled: Boolean(entry.notificationsEnabled ?? true),
								visibility: typeof entry.visibility === 'string' ? entry.visibility : 'PUBLIC',
								language: typeof entry.language === 'string' ? entry.language : 'es',
								theme: typeof entry.theme === 'string' ? entry.theme : 'SYSTEM',
							},
						};
					}),
					total: Number(result.total || 0),
					page: Number(result.page || page),
					limit: Number(result.limit || limit),
					totalPages: Number(result.totalPages || 1),
				});
			} catch (error: any) {
				console.error('[SystemUsersPage] Load error:', error);
				toast.error(error.message || 'Error cargando usuarios');
			} finally {
				setLoading(false);
			}
		},
		[page, limit, roleFilter, statusFilter, search],
	);

	useEffect(() => {
		loadData('initial');
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [page, roleFilter, statusFilter, search]);

	const handleSearch = () => {
		setSearch(searchInput);
		setPage(1); // reset to first page
	};

	const handleActivate = async (profileId: string) => {
		if (busyProfileId) return;
		setBusyProfileId(profileId);
		try {
			await profileApi.activateProfile(profileId);
			toast.success('Usuario activado');
			await loadData('refresh');
		} catch (error: any) {
			toast.error(error.message || 'Error activando usuario');
		} finally {
			setBusyProfileId(null);
		}
	};

	const handleSuspend = async (profileId: string) => {
		if (busyProfileId) return;
		if (!confirm('¿Suspender este usuario?')) return;
		setBusyProfileId(profileId);
		try {
			await profileApi.suspendProfile(profileId);
			toast.success('Usuario suspendido');
			await loadData('refresh');
		} catch (error: any) {
			toast.error(error.message || 'Error suspendiendo usuario');
		} finally {
			setBusyProfileId(null);
		}
	};

	const handleChangeRole = async (profileId: string, currentRole: Role) => {
		if (busyProfileId) return;
		const roles: Role[] = ['COLLECTOR', 'SELLER', 'COMMERCE', 'COMPANY', 'SYSTEM'];
		const newRole = window.prompt(
			`Rol actual: ${currentRole}\nIngresa nuevo rol (${roles.join(', ')}):`,
		);
		if (!newRole) return;
		if (!roles.includes(newRole as Role)) {
			toast.error('Rol inválido');
			return;
		}
		setBusyProfileId(profileId);
		try {
			await profileApi.changeProfileRole(profileId, newRole);
			toast.success(`Rol cambiado a ${newRole}`);
			await loadData('refresh');
		} catch (error: any) {
			toast.error(error.message || 'Error cambiando rol');
		} finally {
			setBusyProfileId(null);
		}
	};

	if (loading && !data) {
		return (
			<div className="flex h-64 items-center justify-center">
				<div className="text-muted-foreground">Cargando usuarios...</div>
			</div>
		);
	}

	const profiles = data?.items || [];
	const totalPages = data?.totalPages || 1;

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-3xl font-bold">Gestión de Usuarios</h1>
				<p className="text-muted-foreground mt-2">
					Administración global de perfiles, roles y estado de actores.
				</p>
			</div>

			{/* Filters */}
			<div className="flex flex-wrap gap-3 items-end">
				<div className="flex-1 min-w-[200px]">
					<label className="block text-sm font-medium mb-1">Buscar</label>
					<div className="flex gap-2">
						<input
							type="text"
							placeholder="Username, email, displayName..."
							value={searchInput}
							onChange={(e) => setSearchInput(e.target.value)}
							onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
							className="flex-1 px-3 py-2 border rounded-md text-sm"
						/>
						<button
							onClick={handleSearch}
							className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm"
						>
							🔍
						</button>
					</div>
				</div>

				<div>
					<label className="block text-sm font-medium mb-1">Rol</label>
					<select
						value={roleFilter}
						onChange={(e) => {
							setRoleFilter(e.target.value);
							setPage(1);
						}}
						className="px-3 py-2 border rounded-md text-sm"
					>
						<option value="">Todos</option>
						<option value="COLLECTOR">Collector</option>
						<option value="SELLER">Seller</option>
						<option value="COMMERCE">Commerce</option>
						<option value="COMPANY">Company</option>
						<option value="SYSTEM">System</option>
					</select>
				</div>

				<div>
					<label className="block text-sm font-medium mb-1">Estado</label>
					<select
						value={statusFilter}
						onChange={(e) => {
							setStatusFilter(e.target.value);
							setPage(1);
						}}
						className="px-3 py-2 border rounded-md text-sm"
					>
						<option value="">Todos</option>
						<option value="PENDING">Pending</option>
						<option value="ACTIVE">Active</option>
						<option value="SUSPENDED">Suspended</option>
						<option value="DISABLED">Disabled</option>
					</select>
				</div>

				<button
					onClick={() => loadData('refresh')}
					disabled={loading}
					className="px-4 py-2 border rounded-md hover:bg-slate-50 disabled:opacity-50 text-sm"
				>
					🔄 Refrescar
				</button>
			</div>

			{/* Stats */}
			<div className="flex gap-4 text-sm text-muted-foreground">
				<div>
					<span className="font-medium text-foreground">{data?.total || 0}</span> usuarios
				</div>
				<div>
					Página{' '}
					<span className="font-medium text-foreground">
						{page}/{totalPages}
					</span>
				</div>
			</div>

			{/* Table */}
			<div className="overflow-x-auto border rounded-lg">
				<table className="w-full text-sm">
					<thead className="bg-slate-50 text-left">
						<tr>
							<th className="px-4 py-3 font-medium">Usuario</th>
							<th className="px-4 py-3 font-medium">Rol</th>
							<th className="px-4 py-3 font-medium">Estado</th>
							<th className="px-4 py-3 font-medium">XP / Nivel</th>
							<th className="px-4 py-3 font-medium">Reputación</th>
							<th className="px-4 py-3 font-medium">Trust</th>
							<th className="px-4 py-3 font-medium">Creado</th>
							<th className="px-4 py-3 font-medium text-right">Acciones</th>
						</tr>
					</thead>
					<tbody className="divide-y">
						{profiles.length === 0 && (
							<tr>
								<td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
									No hay usuarios con los filtros aplicados.
								</td>
							</tr>
						)}
						{profiles.map((profile) => {
							const isBusy = busyProfileId === profile.id;
							return (
								<tr key={profile.id} className="hover:bg-slate-50">
									<td className="px-4 py-3">
										<div className="flex items-center gap-2">
											{profile.avatarUrl && (
												<img
													src={profile.avatarUrl}
													alt=""
													className="w-8 h-8 rounded-full object-cover"
												/>
											)}
											<div>
												<div className="font-medium">
													{profile.displayName || profile.username || 'Sin nombre'}
												</div>
												<div className="text-xs text-muted-foreground">
													{profile.username ? `@${profile.username}` : profile.authUserId.substring(0, 8)}
												</div>
											</div>
										</div>
									</td>
									<td className="px-4 py-3">
										<span
											className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
												profile.actor?.role === 'SYSTEM'
													? 'bg-purple-100 text-purple-800'
													: profile.actor?.role === 'COMPANY'
														? 'bg-indigo-100 text-indigo-800'
														: profile.actor?.role === 'COMMERCE'
															? 'bg-blue-100 text-blue-800'
															: profile.actor?.role === 'SELLER'
																? 'bg-green-100 text-green-800'
																: 'bg-slate-100 text-slate-800'
											}`}
										>
											{profile.actor?.role || 'N/A'}
										</span>
									</td>
									<td className="px-4 py-3">
										<span
											className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
												profile.actor?.status === 'ACTIVE'
													? 'bg-green-100 text-green-800'
													: profile.actor?.status === 'SUSPENDED'
														? 'bg-yellow-100 text-yellow-800'
														: profile.actor?.status === 'DISABLED'
															? 'bg-red-100 text-red-800'
															: 'bg-gray-100 text-gray-800'
											}`}
										>
											{profile.actor?.status || 'N/A'}
										</span>
									</td>
									<td className="px-4 py-3">
										<div className="text-xs">
											<div className="font-medium">{profile.xp} XP</div>
											<div className="text-muted-foreground">Nivel {profile.level}</div>
										</div>
									</td>
									<td className="px-4 py-3 text-xs">
										{profile.actor?.reputationScore || '0'}
									</td>
									<td className="px-4 py-3 text-xs">{profile.actor?.trustLevel || 1}</td>
									<td className="px-4 py-3 text-xs text-muted-foreground">
										{new Date(profile.createdAt).toLocaleDateString()}
									</td>
									<td className="px-4 py-3">
										<div className="flex justify-end gap-2">
											{profile.actor?.status === 'ACTIVE' && (
												<button
													onClick={() => handleSuspend(profile.id)}
													disabled={isBusy}
													className="px-2 py-1 text-xs bg-yellow-100 text-yellow-800 rounded hover:bg-yellow-200 disabled:opacity-50"
												>
													Suspender
												</button>
											)}
											{(profile.actor?.status === 'SUSPENDED' ||
												profile.actor?.status === 'DISABLED' ||
												profile.actor?.status === 'PENDING') && (
												<button
													onClick={() => handleActivate(profile.id)}
													disabled={isBusy}
													className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded hover:bg-green-200 disabled:opacity-50"
												>
													Activar
												</button>
											)}
											{profile.actor && (
												<button
													onClick={() => handleChangeRole(profile.id, profile.actor!.role)}
													disabled={isBusy}
													className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded hover:bg-blue-200 disabled:opacity-50"
												>
													Cambiar Rol
												</button>
											)}
										</div>
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>

			{/* Pagination */}
			{totalPages > 1 && (
				<div className="flex justify-center gap-2">
					<button
						onClick={() => setPage((p) => Math.max(1, p - 1))}
						disabled={page === 1 || loading}
						className="px-3 py-1 border rounded hover:bg-slate-50 disabled:opacity-50 text-sm"
					>
						← Anterior
					</button>
					<div className="px-3 py-1 text-sm">
						{page} / {totalPages}
					</div>
					<button
						onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
						disabled={page === totalPages || loading}
						className="px-3 py-1 border rounded hover:bg-slate-50 disabled:opacity-50 text-sm"
					>
						Siguiente →
					</button>
				</div>
			)}
		</div>
	);
}

