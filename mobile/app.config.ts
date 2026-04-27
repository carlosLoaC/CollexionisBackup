import type { ConfigContext, ExpoConfig } from 'expo/config';
import fs from 'node:fs';
import path from 'node:path';

const APP_VARIANT = process.env.APP_VARIANT ?? 'development';
const isProduction = APP_VARIANT === 'production';
const DEFAULT_BRAND_BACKGROUND_TOKEN = '194 68% 14%';
const DEFAULT_EAS_PROJECT_ID = '0fd0c049-f9c2-4002-9054-d86dfd24c174';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const hslTokenToHex = (token: string): string => {
	const match = token.match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
	if (!match) {
		return '#0A2233';
	}

	const hue = Number(match[1]);
	const saturation = Number(match[2]) / 100;
	const lightness = Number(match[3]) / 100;
	const channel = (channelIndex: number): number => {
		const k = (channelIndex + hue / 30) % 12;
		const a = saturation * Math.min(lightness, 1 - lightness);
		return clamp01(lightness - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1))));
	};

	const toHex = (value: number) => Math.round(value * 255).toString(16).padStart(2, '0');
	return `#${toHex(channel(0))}${toHex(channel(8))}${toHex(channel(4))}`.toUpperCase();
};

const readPetrolioBackgroundToken = () => {
	try {
		const colorsFile = path.resolve(__dirname, '../lib/src/design/colors.ts');
		const source = fs.readFileSync(colorsFile, 'utf8');
		const petrolioSection = source.match(/export const PetrolioPalette[\s\S]*?tokens:\s*\{([\s\S]*?)\},\s*\}/)?.[1];
		const backgroundToken = petrolioSection?.match(/background:\s*'([^']+)'/)?.[1];
		return backgroundToken ?? DEFAULT_BRAND_BACKGROUND_TOKEN;
	} catch {
		return DEFAULT_BRAND_BACKGROUND_TOKEN;
	}
};

const BRAND_BACKGROUND = hslTokenToHex(readPetrolioBackgroundToken());

const readEnvValue = (key: string) => {
	const files = [path.resolve(__dirname, '.env'), path.resolve(__dirname, '.env.production')];
	for (const filePath of files) {
		try {
			if (!fs.existsSync(filePath)) continue;
			const source = fs.readFileSync(filePath, 'utf8');
			const match = source.match(new RegExp(`^${key}=(.*)$`, 'm'));
			if (!match) continue;
			const value = match[1].trim().replace(/^['\"]|['\"]$/g, '');
			if (value) return value;
		} catch {
			// Ignore file parsing errors and continue with other sources.
		}
	}
	return '';
};

const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || readEnvValue('EAS_PROJECT_ID') || DEFAULT_EAS_PROJECT_ID;

export default ({ config }: ConfigContext): ExpoConfig => ({
	...config,
	name: isProduction ? 'Collexionis' : 'Collexionis Dev',
	slug: 'collexionis',
	version: '1.0.0',
	orientation: 'portrait',
	icon: '../Cx.png',
	scheme: 'collexionis',
	userInterfaceStyle: 'automatic',
	newArchEnabled: true,
	splash: {
		image: '../Cx-removebg.png',
		resizeMode: 'contain',
		backgroundColor: BRAND_BACKGROUND,
	},
	updates: {
		...(EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } : {}),
		checkAutomatically: 'ON_LOAD',
		fallbackToCacheTimeout: 0,
	},
	runtimeVersion: {
		policy: 'appVersion',
	},
	ios: {
		supportsTablet: true,
		infoPlist: {
			UIViewControllerBasedStatusBarAppearance: false,
		},
		bundleIdentifier: isProduction ? 'com.collexionis.app' : 'com.collexionis.app.dev',
	},
	android: {
		adaptiveIcon: {
			foregroundImage: '../Cx-removebg.png',
			backgroundColor: BRAND_BACKGROUND,
		},
		splash: {
			image: '../Cx-removebg.png',
			resizeMode: 'contain',
			backgroundColor: BRAND_BACKGROUND,
		},
		edgeToEdgeEnabled: true,
		package: isProduction ? 'com.collexionis.app' : 'com.collexionis.app.dev',
	},
	web: {
		output: 'static',
		favicon: '../Cx.png',
	},
	plugins: [
		'expo-router',
		'expo-updates',
		'expo-secure-store',
		'expo-localization',
		[
			'expo-local-authentication',
			{
				faceIDPermission: 'Collexionis uses Face ID/Touch ID to secure your account access.',
			},
		],
		[
			'expo-image-picker',
			{
				cameraPermission: 'Collexionis needs camera access for future item authentication modules.',
				photosPermission: 'Collexionis needs photo library access so you can attach item images.',
			},
		],
		[
			'expo-notifications',
			{
				icon: '../Cx-removebg.png',
				color: BRAND_BACKGROUND,
				defaultChannel: 'default',
				sounds: [],
			},
		],
		[
			'expo-location',
			{
				locationWhenInUsePermission: 'Collexionis uses your location to calculate nearby distance and improve matching.',
			},
		],
		'@maplibre/maplibre-react-native',
		...(isProduction ? [] : ['expo-dev-client']),
		[
			'expo-splash-screen',
			{
				image: '../Cx-removebg.png',
				resizeMode: 'contain',
				backgroundColor: BRAND_BACKGROUND,
			},
		],
	],
	experiments: {
		typedRoutes: true,
	},
	extra: {
		brandBackground: BRAND_BACKGROUND,
		...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
	},
});
