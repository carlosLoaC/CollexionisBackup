import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { reportCrash } from '../../utils/crash-reporter';
import { Colors } from '../../constants/globals';

type State = {
  hasError: boolean;
  errorMessage: string | null;
};

type Props = {
  children: React.ReactNode;
};

/**
 * Top-level error boundary. Catches render/lifecycle errors anywhere in the
 * React tree, forwards them to the crash reporter, and shows a recoverable
 * fallback UI so the user can retry without force-killing the app.
 *
 * i18n note: this sits above I18nProvider and ThemeContext, so both copy and
 * colors are hardcoded to petrolio defaults to guarantee the fallback renders
 * even if theme/i18n trees themselves crashed during boot.
 */
const fallbackPalette = Colors.petrolio;

export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: unknown): State {
    const message =
      error instanceof Error ? error.message : 'Error desconocido';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportCrash(error, {
      source: 'error-boundary',
      componentStack: info.componentStack ?? null,
    });
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <View style={[styles.container, { backgroundColor: fallbackPalette.background }]}>
        <Text style={[styles.title, { color: fallbackPalette.ivoryWhite }]}>
          Algo salió mal
        </Text>
        <Text style={[styles.body, { color: fallbackPalette.ivoryWhite, opacity: 0.75 }]}>
          {this.state.errorMessage ??
            'Ocurrió un error inesperado. Inténtalo nuevamente.'}
        </Text>
        <Pressable
          onPress={this.handleReset}
          accessibilityRole="button"
          accessibilityLabel="Reintentar"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: fallbackPalette.primary },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.buttonText, { color: fallbackPalette.primaryForeground }]}>
            Reintentar
          </Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },
  button: {
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 999,
  },
  buttonText: {
    fontWeight: '600',
    fontSize: 15,
    letterSpacing: 0.3,
  },
});
