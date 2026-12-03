/**
 * Design tokens taken from the approved V1 mocks (D15, docs/inception/mocks/v1/).
 * The app has one dark theme; there is no light theme in V1.
 */
import { Platform } from 'react-native';

export const Colors = {
  background: '#0F1115',
  surface: '#171A20',
  surfaceRaised: '#1D2129',
  border: '#262B33',
  borderStrong: '#343A44',
  text: '#F2F4F7',
  textSoft: '#C3C9D2',
  textMuted: '#9AA3AF',
  textFaint: '#6B7380',
  accent: '#C8F25A',
  accentHover: '#E2FF9A',
  accentTint: 'rgba(200,242,90,0.10)',
  onAccent: '#0F1115',
} as const;

export const Radius = { sm: 12, md: 14, lg: 16 } as const;

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;

/** Inter for text, Space Grotesk for headings and numbers. Not bundled yet: system fallbacks apply. */
export const Fonts = {
  text: Platform.select({ web: 'Inter, system-ui, sans-serif', default: undefined }),
  display: Platform.select({ web: "'Space Grotesk', Inter, system-ui, sans-serif", default: undefined }),
} as const;

export const Type = {
  title: { fontSize: 28, fontWeight: '700', color: Colors.text, fontFamily: Fonts.display },
  caption: { fontSize: 13, color: Colors.textMuted, fontFamily: Fonts.text },
  section: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontFamily: Fonts.text,
  },
  body: { fontSize: 15, color: Colors.text, fontFamily: Fonts.text },
} as const;
