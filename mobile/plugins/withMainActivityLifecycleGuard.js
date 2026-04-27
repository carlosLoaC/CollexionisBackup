const { withMainActivity } = require('expo/config-plugins');

/**
 * Defensive guard: React Native 0.81 ReactActivityDelegate.onUserLeaveHint calls
 * requireNonNull on an internal delegate that can be null during early lifecycle
 * events (cold-start via deep link into DevLauncher). That NPE kills the process
 * before the JS bundle loads. This plugin injects a try/catch around the super
 * call in MainActivity so the lifecycle event can never crash the app.
 *
 * Single path: on every prebuild the marker is checked; if absent, the override
 * is injected. No conditionals. Idempotent.
 */
const MARKER = '// @generated collexionis-onUserLeaveHint-guard';

const OVERRIDE = [
	'',
	'  ' + MARKER,
	'  override fun onUserLeaveHint() {',
	'      try {',
	'          super.onUserLeaveHint()',
	'      } catch (t: Throwable) {',
	'          android.util.Log.w("MainActivity", "onUserLeaveHint suppressed: ${t.javaClass.simpleName}")',
	'      }',
	'  }',
	'',
].join('\n');

function withMainActivityLifecycleGuard(config) {
	return withMainActivity(config, (modConfig) => {
		const file = modConfig.modResults;
		if (file.language !== 'kt') {
			throw new Error(
				'[withMainActivityLifecycleGuard] Expected Kotlin MainActivity; got ' + file.language,
			);
		}

		if (file.contents.includes(MARKER)) {
			return modConfig;
		}

		const classCloseIndex = file.contents.lastIndexOf('}');
		if (classCloseIndex === -1) {
			throw new Error('[withMainActivityLifecycleGuard] Could not locate class closing brace');
		}

		file.contents =
			file.contents.slice(0, classCloseIndex) +
			OVERRIDE +
			file.contents.slice(classCloseIndex);

		return modConfig;
	});
}

module.exports = withMainActivityLifecycleGuard;
