"use client";

import { InspectorBibliography } from "@/components/inspectors/InspectorBibliography";
import { brandFont } from "@/components/shell/brand-font";
import { useInspector } from "@/contexts/InspectorContext";
import { useActorId } from "@/hooks/useActorId";
import { inventoryApi } from "@collexionis/lib";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type CollectionInspectorProps = {
	collection: {
		id: string;
		name: string;
		description?: string;
		imageUrl?: string;
		itemsCount?: number;
		year?: number;
		manufacturer?: string;
		userCollectionId?: string;
	};
	selected?: boolean;
};

const cache = new Map<string, { data: any; expires: number }>();
const TTL_MS = 60_000;

function normalizeUserCollectionDetail(detail: any) {
	return {
		...detail,
		nickname: detail?.nickname ?? detail?.Nickname,
		status: detail?.status ?? detail?.Status,
		condition: detail?.condition ?? detail?.Condition,
		pricePaid: detail?.pricePaid ?? detail?.PricePaid,
		location: detail?.location ?? detail?.Location,
		notes: detail?.notes ?? detail?.Notes,
		createdAt: detail?.createdAt ?? detail?.CreatedAt,
		collection: detail?.collection,
	};
}

export function CollectionInspector({ collection }: CollectionInspectorProps) {
	const { actorId, isLoading: actorLoading } = useActorId();
	const { inspectorData } = useInspector();
	const [detail, setDetail] = useState<any | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const mountedRef = useRef(true);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	useEffect(() => {
		const userCollectionId = collection.userCollectionId;
		if (actorLoading) return;
		if (!userCollectionId || !actorId) {
			setDetail(null);
			return;
		}

		const key = `uc:${userCollectionId}`;
		const cached = cache.get(key);
		if (cached && cached.expires > Date.now()) {
			setDetail(cached.data);
			return;
		}

		setLoading(true);
		setError(null);
		inventoryApi
			.getUserCollectionById(userCollectionId)
			.then((data) => {
				if (!mountedRef.current) return;
				const normalized = normalizeUserCollectionDetail(data);
				setDetail(normalized);
				cache.set(key, { data: normalized, expires: Date.now() + TTL_MS });
			})
			.catch((e) => {
				if (!mountedRef.current) return;
				setError(e instanceof Error ? e.message : "Error cargando colección");
			})
			.finally(() => mountedRef.current && setLoading(false));
	}, [collection.userCollectionId, actorId, actorLoading]);

	const name = collection.name || detail?.collection?.name || "Colección";
	const nickname = detail?.nickname;
	const imageUrl = collection.imageUrl || detail?.collection?.imageUrl;
	const year = collection.year ?? detail?.collection?.year;
	const manufacturer =
		collection.manufacturer ?? detail?.collection?.publisher?.name;
	const itemsCount = collection.itemsCount ?? detail?.collection?.totalItems;

	const status = detail?.status;
	const condition = detail?.condition;
	const pricePaid = detail?.pricePaid;
	const location = detail?.location;
	const notes = detail?.notes;

	return (
		<div
			className="
				h-full flex flex-col text-foreground
			"
		>
			{/* HEADER */}
			<div className="relative flex-shrink-0 border-b border-border/40">
				<div className="relative h-[180px] overflow-hidden">
					{imageUrl ? (
						<Image
							src={imageUrl}
							alt={name}
							fill
							className="object-cover"
							sizes="33vw"
						/>
					) : (
						<div className="flex h-full w-full items-center justify-center text-5xl text-foreground/10">
							📡
						</div>
					)}

					{/* Overlays */}
					<div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/55 to-transparent" />
					<div className="absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--cx-primary)/0.12),transparent_45%)]" />
					<div className="absolute inset-0 border-b border-border/40" />

					{/* Titles */}
					<div className="absolute bottom-3 left-4 z-10">
						{nickname && (
							<div
								className={[
									brandFont.className,
									"text-[14px] font-semibold tracking-[0.14em] uppercase text-foreground/90",
								].join(" ")}
							>
								{nickname}
							</div>
						)}
						<div
							className={[
								brandFont.className,
								"text-[12px] font-semibold tracking-[0.08em] uppercase text-foreground/70",
							].join(" ")}
						>
							{name}
						</div>
					</div>
				</div>
			</div>

			{/* CONTENT */}
			<div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-4">
				{error && (
					<div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
						{error}
					</div>
				)}

				{loading && (
					<div className="rounded-md border border-border/40 bg-card/40 px-3 py-2 text-xs text-muted-foreground">
						Cargando…
					</div>
				)}

				{/* COLLECTION INFO */}
				<section
					className="
						relative rounded-xl
						bg-card/40
						border border-border/40
						backdrop-blur-sm
						p-4
					"
				>
					<div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
					<h4
						className={[
							brandFont.className,
							"text-[12px] font-semibold tracking-[0.12em] uppercase text-foreground/85 mb-3",
						].join(" ")}
					>
						Información de la colección
					</h4>
					<div className="text-[11px] text-muted-foreground space-y-1">
						<div>
							Fabricante:{" "}
							<span className="text-foreground font-medium">
								{manufacturer || "—"}
							</span>
						</div>
						<div>
							Año:{" "}
							<span className="text-foreground font-medium">
								{year || "—"}
							</span>
						</div>
						<div>
							Ítems:{" "}
							<span className="text-foreground font-medium">
								{itemsCount || "—"}
							</span>
						</div>
						{collection.description && (
							<div className="pt-2">{collection.description}</div>
						)}
					</div>
				</section>

				{/* INVENTORY */}
				<section
					className="
						relative rounded-xl
						bg-card/40
						border border-border/40
						backdrop-blur-sm
						p-4
					"
				>
					<div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
					<h4
						className={[
							brandFont.className,
							"text-[12px] font-semibold tracking-[0.12em] uppercase text-foreground/85 mb-3",
						].join(" ")}
					>
						Mi inventario
					</h4>
					<div className="text-[11px] text-muted-foreground space-y-1">
						<div>
							Estado:{" "}
							<span className="text-foreground font-medium">
								{status || "—"}
							</span>
						</div>
						<div>
							Condición:{" "}
							<span className="text-foreground font-medium">
								{condition || "—"}
							</span>
						</div>
						<div>
							Precio pagado:{" "}
							<span className="text-foreground font-medium">
								{pricePaid ?? "—"}
							</span>
						</div>
						<div>
							Ubicación:{" "}
							<span className="text-foreground font-medium">
								{location || "—"}
							</span>
						</div>
						<div>
							Notas:{" "}
							<span className="text-foreground font-medium">
								{notes || "—"}
							</span>
						</div>
					</div>
				</section>

				{/* PROGRESS */}
				<section
					className="
						relative rounded-xl
						bg-card/40
						border border-border/40
						backdrop-blur-sm
						p-4
					"
				>
					<div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
					<h4
						className={[
							brandFont.className,
							"text-[12px] font-semibold tracking-[0.12em] uppercase text-foreground/85 mb-3",
						].join(" ")}
					>
						Estado y progreso
					</h4>
					<div className="text-[11px] text-muted-foreground">
						Progreso:{" "}
						<span className="text-foreground font-medium">—</span>
					</div>
				</section>

				<InspectorBibliography
					data={inspectorData ?? null}
					activeCopy={{
						nickname,
						status,
						condition,
						purchasePrice: pricePaid,
						location,
						acquiredAt: detail?.createdAt,
					}}
				/>
			</div>
		</div>
	);
}

export default CollectionInspector;
