import Link from 'next/link';

export default function NotFound() {
	return (
		<div
			style={{
				minHeight: '100vh',
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				justifyContent: 'center',
				gap: '1rem',
				padding: '2rem',
				textAlign: 'center',
			}}
		>
			<h1 style={{ fontSize: '1.75rem', fontWeight: 600 }}>404</h1>
			<p>Esta página no existe.</p>
			<Link href="/" style={{ textDecoration: 'underline' }}>
				Volver al inicio
			</Link>
		</div>
	);
}
