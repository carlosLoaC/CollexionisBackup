'use client';

/**
 * Global error boundary for the App Router.
 *
 * Must render its own <html> and <body> because it replaces the root layout
 * when an unrecoverable error bubbles up. This prevents Next.js from falling
 * back to the pages-router _error page (which imports <Html> from
 * next/document and breaks the build).
 */
export default function GlobalError({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	return (
		<html lang="es">
			<body
				style={{
					minHeight: '100vh',
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					justifyContent: 'center',
					gap: '1rem',
					fontFamily:
						'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
					background: '#0f1a2a',
					color: '#f5f5f5',
					padding: '2rem',
					textAlign: 'center',
				}}
			>
				<h1 style={{ fontSize: '1.75rem', fontWeight: 600 }}>Collexionis</h1>
				<p style={{ maxWidth: 480 }}>
					Algo salió mal. Por favor intenta de nuevo en unos instantes.
				</p>
				{error?.digest ? (
					<p style={{ fontSize: '0.75rem', opacity: 0.6 }}>ref: {error.digest}</p>
				) : null}
				<button
					type="button"
					onClick={reset}
					style={{
						padding: '0.6rem 1.2rem',
						borderRadius: 8,
						border: '1px solid rgba(255,255,255,0.2)',
						background: 'transparent',
						color: '#f5f5f5',
						cursor: 'pointer',
					}}
				>
					Reintentar
				</button>
			</body>
		</html>
	);
}
