import { ApiBootstrap } from '@/contexts/ApiBootstrap';
import { AuthProvider } from '@/contexts/AuthProvider';
import { I18nProvider } from '@/contexts/I18nProvider';
import { ThemeProvider } from '@/components/ui/theme-provider';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';
import type { Metadata } from 'next';
import './globals.css';
import { buildThemeTokensCss } from './theme-tokens';

const siteUrl = 'https://www.collexionis.com';
const themeTokensCss = buildThemeTokensCss();
const seoTitle = 'Collexionis | Plataforma profesional para coleccionistas';
const seoDescription =
	'Collexionis es la plataforma profesional para coleccionistas: inventario verificable, trazabilidad de piezas, comunidad y mercado de intercambio con reputación. Ideal para fanáticos de estampitas, cartas y coleccionables.';

const structuredData = {
	'@context': 'https://schema.org',
	'@graph': [
		{
			'@type': 'Organization',
			'@id': `${siteUrl}/#organization`,
			name: 'Collexionis',
			alternateName: ['Collexionis App', 'CollexionisApp'],
			url: siteUrl,
			logo: {
				'@type': 'ImageObject',
				url: `${siteUrl}/favicon-cx.png`,
				width: 512,
				height: 512,
			},
			description: seoDescription,
			sameAs: [
				'https://www.facebook.com/profile.php?id=61576561630769',
				'https://www.instagram.com/collexionisapp/',
				'https://www.tiktok.com/@collexionisapp',
			],
		},
		{
			'@type': 'WebSite',
			'@id': `${siteUrl}/#website`,
			name: 'Collexionis',
			url: siteUrl,
			description: seoDescription,
			inLanguage: 'es-CO',
			publisher: {
				'@id': `${siteUrl}/#organization`,
			},
		},
		{
			'@type': 'WebPage',
			'@id': `${siteUrl}/#webpage`,
			url: siteUrl,
			name: 'Collexionis',
			description: seoDescription,
			isPartOf: {
				'@id': `${siteUrl}/#website`,
			},
			about: {
				'@id': `${siteUrl}/#organization`,
			},
			inLanguage: 'es-CO',
		},
	],
};

export const metadata: Metadata = {
	metadataBase: new URL(siteUrl),
	title: {
		default: seoTitle,
		template: '%s | Collexionis',
	},
	description: seoDescription,
	applicationName: 'Collexionis',
	referrer: 'origin-when-cross-origin',
	creator: 'Collexionis',
	publisher: 'Collexionis',
	authors: [{ name: 'Collexionis', url: siteUrl }],
	formatDetection: {
		email: false,
		address: false,
		telephone: false,
	},
	appleWebApp: {
		title: 'Collexionis',
		capable: true,
		statusBarStyle: 'default',
	},
	alternates: {
		canonical: siteUrl,
	},
	robots: {
		index: true,
		follow: true,
		googleBot: {
			index: true,
			follow: true,
			'max-image-preview': 'large',
			'max-snippet': -1,
			'max-video-preview': -1,
		},
	},
	keywords: [
		'coleccionismo',
		'coleccionistas',
		'plataforma para coleccionistas',
		'gestión de colecciones',
		'inventario de colecciones',
		'coleccionables premium',
		'piezas únicas',
		'validación de coleccionables',
		'mercado de coleccionismo',
		'intercambio',
		'inventario',
		'comunidad',
		'colecciones premium',
	],
	category: 'collectibles',
	openGraph: {
		title: seoTitle,
		description: seoDescription,
		url: siteUrl,
		siteName: 'Collexionis',
		locale: 'es_CO',
		type: 'website',
		images: [
			{
				url: `${siteUrl}/og-image.png`,
				width: 1200,
				height: 630,
				alt: 'Collexionis - Plataforma premium para coleccionistas',
			},
		],
	},
	twitter: {
		card: 'summary_large_image',
		title: seoTitle,
		description: seoDescription,
		images: [`${siteUrl}/og-image.png`],
	},
	icons: {
		icon: [
			{ url: '/favicon-cx-48.png', type: 'image/png', sizes: '48x48' },
			{ url: '/favicon-cx-64.png', type: 'image/png', sizes: '64x64' },
			{ url: '/favicon-cx-32.png', type: 'image/png', sizes: '32x32' },
			{ url: '/favicon-cx-16.png', type: 'image/png', sizes: '16x16' },
			{ url: '/favicon.ico', sizes: 'any' },
		],
		shortcut: [{ url: '/favicon-cx-48.png', type: 'image/png', sizes: '48x48' }],
		apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
	},
	manifest: '/site.webmanifest',
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="es" suppressHydrationWarning>
			<head>
				<style id="cx-theme-tokens" dangerouslySetInnerHTML={{ __html: themeTokensCss }} />
				<meta name="theme-color" content="#3c1b0b" />
				<meta name="apple-mobile-web-app-title" content="Collexionis" />
				<meta name="application-name" content="Collexionis" />
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
				/>
			</head>
			<body className="font-sans">
				<ThemeProvider
					attribute="class"
					defaultTheme="petrolio"
					enableSystem={false}
					disableTransitionOnChange
					themes={['petrolio', 'amatista', 'dark']}
					storageKey="collexionis-theme"
				>
					<I18nProvider>
						<AuthProvider>{children}</AuthProvider>
					</I18nProvider>
					<ApiBootstrap />
					<ThemeSwitcher />
				</ThemeProvider>
			</body>
		</html>
	);
}
