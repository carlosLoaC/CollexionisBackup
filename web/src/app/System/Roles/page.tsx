'use client';

import { profileApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

export default function SystemRolesPage() {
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
				setError(e instanceof Error ? e.message : 'No se pudieron cargar roles');
			} finally {
				setLoading(false);
			}
		};
		void run();
	}, []);

	const roles = [
		{
			name: 'COLLECTOR',
			description:
				'Usuario coleccionista estándar. Puede gestionar colecciones propias, intercambiar items, participar en votaciones y acumular XP.',
			permissions: [
				'Crear y gestionar UserCollection / UserItem',
				'Publicar y responder ofertas de intercambio',
				'Votar en sugerencias wiki',
				'Acumular XP y logros',
			],
		},
		{
			name: 'SELLER',
			description:
				'Usuario vendedor. Mismas capacidades que COLLECTOR + puede listar items en showcase público y procesar transacciones monetarias.',
			permissions: [
				'Todo lo de COLLECTOR',
				'Publicar items en showcase público',
				'Gestionar reputación de vendedor',
				'Procesar transacciones con disputas',
			],
		},
		{
			name: 'COMMERCE',
			description:
				'Organización comercial pequeña. Puede operar como SELLER + gestionar inventarios comerciales, productos y órdenes.',
			permissions: [
				'Todo lo de SELLER',
				'Gestionar productos comerciales',
				'Procesar órdenes de clientes',
				'Gestionar ubicaciones/tiendas',
			],
		},
		{
			name: 'COMPANY',
			description:
				'Organización corporativa (editora, fabricante, distribuidora). Puede validar items oficiales, gestionar empleados y generar reportes de mercado.',
			permissions: [
				'Validar items oficiales (marcados como company-verified)',
				'Gestionar licencias corporativas',
				'Administrar empleados (ActorMembership)',
				'Generar reportes de mercado',
				'Gestionar variantes de productos',
			],
		},
		{
			name: 'SYSTEM',
			description:
				'Administrador global de la plataforma. Acceso total a moderación, gestión de usuarios, métricas y auditoría.',
			permissions: [
				'Moderar sugerencias wiki (aprobar/rechazar/purgar)',
				'Gestionar usuarios globales (activar/suspender/cambiar roles)',
				'Resolver disputas de transacciones',
				'Ver métricas y reportes de salud de sistema',
				'Acceder a auditoría global',
			],
		},
	];

	const distribution = useMemo(() => {
		const map = new Map<string, number>();
		for (const profile of profiles) {
			const role = String(profile?.actor?.role || 'UNKNOWN');
			map.set(role, (map.get(role) || 0) + 1);
		}
		return map;
	}, [profiles]);

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-3xl font-bold">Roles del Sistema</h1>
				<p className="text-muted-foreground mt-2">
					Distribución real de actores por rol y matriz de capacidades.
				</p>
			</div>

			{error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

			<div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
				<p className="font-medium text-blue-900">ℹ️ Información</p>
				<p className="text-blue-800 mt-1">
					Los roles están definidos en el enum <code>Rol</code> del esquema Prisma. No hay
					modelo de Roles ni Permissions dinámicos en DB. Para cambiar el rol de un actor,
					usa el panel{' '}
					<a href="/System/Users" className="underline">
						Users
					</a>{' '}
					→ Cambiar Rol.
				</p>
			</div>

			<div className="space-y-4">
				{roles.map((role) => (
					<div key={role.name} className="border rounded-lg p-5 bg-white shadow-sm">
						<div className="flex items-center gap-3 mb-3">
							<span
								className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
									role.name === 'SYSTEM'
										? 'bg-purple-100 text-purple-800'
										: role.name === 'COMPANY'
											? 'bg-indigo-100 text-indigo-800'
											: role.name === 'COMMERCE'
												? 'bg-blue-100 text-blue-800'
												: role.name === 'SELLER'
													? 'bg-green-100 text-green-800'
													: 'bg-slate-100 text-slate-800'
								}`}
							>
								{role.name}
							</span>
							<span className="text-xs text-muted-foreground">{loading ? '…' : `${distribution.get(role.name) || 0} actores`}</span>
						</div>
						<p className="text-sm text-muted-foreground mb-3">{role.description}</p>
						<div>
							<p className="text-xs font-medium text-foreground mb-2">Permisos:</p>
							<ul className="space-y-1">
								{role.permissions.map((perm, idx) => (
									<li key={idx} className="text-xs text-muted-foreground flex items-start gap-2">
										<span className="text-green-600 mt-0.5">✓</span>
										{perm}
									</li>
								))}
							</ul>
						</div>
					</div>
				))}
			</div>

			<div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm">
				<p className="font-medium text-yellow-900">🔧 Futuro: Permissions dinámicos</p>
				<p className="text-yellow-800 mt-1">
					Si se implementa modelo Permission + RolePermission en DB, este panel se
					convertirá en CRUD completo con asignación granular por rol.
				</p>
			</div>
		</div>
	);
}
