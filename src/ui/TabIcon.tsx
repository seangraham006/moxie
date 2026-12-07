import Svg, { Circle, Path, Polyline } from 'react-native-svg';

/** Simple flat line icons for the tab bar; they pick up the tab's tint. */
export function TabIcon({ name, color, focused }: { name: 'log' | 'insights' | 'history' | 'activities' | 'settings'; color: string; focused: boolean }) {
  const stroke = { stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" style={focused ? { filter: `drop-shadow(0px 0px 6px ${color})` } : undefined}>
      {name === 'log' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 8v8M8 12h8" {...stroke} />
        </>
      )}
      {name === 'insights' && (
        <>
          {/* A sparkle in orbit */}
          <Path d="M12 7l1.4 3.6L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.4z" {...stroke} />
          <Path d="M4.5 16.5A9 9 0 0 1 7 5.2M19.5 7.5A9 9 0 0 1 17 18.8" {...stroke} />
        </>
      )}
      {name === 'history' && <Polyline points="3,17 8,11 12,14 17,6 21,9" {...stroke} />}
      {name === 'activities' && (
        <>
          <Circle cx={12} cy={12} r={5} {...stroke} />
          <Path d="M3.5 15.5c3-1 14-5 17-7.5" {...stroke} />
        </>
      )}
      {name === 'settings' && (
        <>
          <Circle cx={12} cy={12} r={3} {...stroke} />
          <Path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" {...stroke} />
        </>
      )}
    </Svg>
  );
}
