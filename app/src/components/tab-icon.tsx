/** Tab bar icons, drawn with the same paths as the approved mocks. */
import type { ColorValue } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

export type TabIconName = 'home' | 'plan' | 'history' | 'exercises' | 'progress';

export function TabIcon({ name, color, size = 22 }: { name: TabIconName; color: ColorValue; size?: number }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...stroke} />}
      {name === 'plan' && <Path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" {...stroke} />}
      {name === 'history' && (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={2} {...stroke} />
          <Path d="M3 10h18M8 3v4M16 3v4" {...stroke} />
        </>
      )}
      {name === 'exercises' && <Path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" {...stroke} />}
      {name === 'progress' && <Path d="M3 20h18M6 16l4-5 4 3 5-7" {...stroke} />}
    </Svg>
  );
}
