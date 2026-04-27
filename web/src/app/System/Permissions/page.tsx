'use client';

import { profileApi } from '@collexionis/lib/api';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

export default function SystemPermissionsPage() {
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [profiles, setProfiles] = useState<any[]>([]);

	useEffect(() => {
		const run = async () => {
			setLoading(true);
			setError(null);
			try {
				const res = await profileApi.getAdminProfiles({ page: 1, limit: 400 });
				setProfiles(Array.isArray(res?.items) ? res.items : []);
			} catch (e) {
				setError(e instanceof Error ? e.message : 'No se pudieron cargar asignaciones de roles');
			} finally {
				setLoading(false);
			}
		};
		void run();
	}, []);

	const rolePopulation = useMemo(() => {
		const map = new Map<string, number>();
		for (const profile of profiles) {
			const role = String(profile?.actor?.role || 'UNKNOWN');
			map.set(role, (map.get(role) || 0) + 1);
		}
		return map;
	}, [profiles]);

	// Permisos principales agrupados por módulo (hardcoded, sin DB)
	const permissions = [
		{
			module: 'Wiki',
			items: [
				{ key: 'wiki.suggest', description: 'Sugerir entidades wiki', roles: ['COLLECTOR', 'SELLER', 'COMMERCE', 'COMPANY'] },
				{ key: 'wiki.approve', description: 'Aprobar sugerencias wiki', roles: ['SYSTEM'] },
				{ key: 'wiki.moderate', description: 'Moderar sugerencias (rechazar, purgar)', roles: ['SYSTEM'] },
			],
		},
		{
			module: 'Inventory',
			items: [
				{ key: 'inventory.collections.create', description: 'Crear UserCollection', roles: ['COLLECTOR', 'SELLER', 'COMMERCE'] },
				{ key: 'inventory.items.create', description: 'Crear UserItem', roles: ['COLLECTOR', 'SELLER', 'COMMERCE'] },
			],
		},
		{
			module: 'Trading',
			items: [
				{ key: 'trading.offers.create', description: 'Crear/responder ofertas', roles: ['COLLECTOR', 'SELLER', 'COMMERCE'] },
				{ key: 'trading.transactions.create', description: 'Iniciar transacciones monetarias', roles: ['SELLER', 'COMMERCE'] },
				{ key: 'trading.disputes.create', description: 'Abrir disputas', roles: ['SELLER', 'COMMERCE'] },
				{ key: 'trading.disputes.resolve', description: 'Resolver disputas como SYSTEM', roles: ['SYSTEM'] },
			],
		},
		{
			module: 'Profile',
			items: [
				{ key: 'profile.xp.earn', description: 'Acumular XP por acciones', roles: ['COLLECTOR', 'SELLER', 'COMMERCE', 'COMPANY'] },
				{ key: 'profile.manage', description: 'Gestionar usuarios globales', roles: ['SYSTEM'] },
			],
		},
		{
			module: 'Commerce',
			items: [
				{ key: 'commerce.products.manage', description: 'Gestionar productos comerciales', roles: ['COMMERCE', 'COMPANY'] },
				{ key: 'commerce.orders.process', description: 'Procesar órdenes de clientes', roles: ['COMMERCE', 'COMPANY'] },
			],
		},
		{
			module: 'Company',
			items: [
				{ key: 'company.validate', description: 'Validar items oficiales', roles: ['COMPANY'] },
				{ key: 'company.employees', description: 'Gestionar empleados (ActorMembership)', roles: ['COMPANY'] },
				{ key: 'company.reports', description: 'Generar reportes de mercado', roles: ['COMPANY'] },
			],
		},
		{
			module: 'System',
			items: [
				{ key: 'system.audit.view', description: 'Ver auditoría global', roles: ['SYSTEM'] },
				{ key: 'system.metrics.view', description: 'Ver métricas de plataforma', roles: ['SYSTEM'] },
				{ key: 'system.health.view', description: 'Ver salud de microservicios', roles: ['SYSTEM'] },
			],
		},
	];

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-3xl font-bold">Permisos del Sistema</h1>
				<p className="text-muted-foreground mt-2">
					Matriz operativa de permisos por rol + densidad real de asignación en actores.
				</p>
			</div>

			{error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

			<div className="grid grid-cols-2 md:grid-cols-5 gap-3">
				{['COLLECTOR', 'SELLER', 'COMMERCE', 'COMPANY', 'SYSTEM'].map((role) => (
					<div key={role} className="rounded-lg border border-border/20 bg-background/10 px-3 py-2 text-sm">
						<p className="text-muted-foreground text-xs">{role}</p>
						<p className="font-semibold">{loading ? '…' : rolePopulation.get(role) || 0}</p>
					</div>
				))}
			</div>

			<div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
				<p className="font-medium text-blue-900">ℹ️ Información</p>
				<p className="text-blue-800 mt-1">
					Los permisos se derivan del rol del actor (<code>Actor.role</code>). No hay tabla de permisos dinámicos actualmente.
					Para cambiar capacidades de un usuario, cambia su rol desde{' '}
					<Link href="/System/Users" className="underline">
						Users
					</Link>
					.
				</p>
			</div>

			<div className="space-y-6">
				{permissions.map((moduleGroup) => (
					<div key={moduleGroup.module} className="border rounded-lg p-5 bg-white shadow-sm">
						<h2 className="text-lg font-semibold mb-4">{moduleGroup.module}</h2>
						<div className="overflow-x-auto">
							<table className="w-full text-sm">
								<thead className="bg-slate-50 text-left">
									<tr>
										<th className="px-3 py-2 font-medium">Permiso</th>
										<th className="px-3 py-2 font-medium">Descripción</th>
										<th className="px-3 py-2 font-medium">Roles autorizados</th>
									</tr>
								</thead>
								<tbody className="divide-y">
									{moduleGroup.items.map((perm) => (
										<tr key={perm.key} className="hover:bg-slate-50">
											<td className="px-3 py-2 font-mono text-xs">{perm.key}</td>
											<td className="px-3 py-2 text-muted-foreground">{perm.description}</td>
											<td className="px-3 py-2">
												<div className="flex flex-wrap gap-1">
													{perm.roles.map((role) => (
														<span
															key={role}
															className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
																role === 'SYSTEM'
																	? 'bg-purple-100 text-purple-800'
																	: role === 'COMPANY'
																		? 'bg-indigo-100 text-indigo-800'
																		: role === 'COMMERCE'
																			? 'bg-blue-100 text-blue-800'
																			: role === 'SELLER'
																				? 'bg-green-100 text-green-800'
																				: 'bg-slate-100 text-slate-800'
															}`}
														>
															{role} ({loading ? '…' : rolePopulation.get(role) || 0})
														</span>
													))}
												</div>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				))}
			</div>

			<div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm">
				<p className="font-medium text-yellow-900">🔧 Futuro: Gestión dinámica de permisos</p>
				<p className="text-yellow-800 mt-1">
					Implementar modelo <code>Permission</code> + <code>RolePermission</code> para asignación granular y flexible sin hardcodear lógica.
				</p>
			</div>
		</div>
	);
}
