/**
 * Line chart for the exercise page (mock v1/Progress.dc.html), drawn with react-native-svg and
 * hand-written scales (D28): three grid lines with labels from the data, a line through the
 * sessions, the newest point marked, dates below. No network, works on Android and web.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { tr } from '@/i18n';
import { Colors, Fonts } from '@/constants/theme';

import type { Point } from './stats';

const HEIGHT = 180;
const LEFT = 40;
const RIGHT = 10;
const TOP = 14;
const BOTTOM = 26;
const DAY = 24 * 3600 * 1000;

export interface Scale {
  min: number;
  max: number;
  ticks: number[];
}

/** Value scale with a little room above and below; a flat series gets a band around its value. */
export function valueScale(values: number[]): Scale {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 1e-9) {
    const pad = Math.max(1, Math.abs(max) * 0.05);
    min -= pad;
    max += pad;
  } else {
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
  }
  return { min, max, ticks: [max, (min + max) / 2, min] };
}

/** Up to three date labels (first, middle, last); months when the series spans more than two months. */
export function dateLabels(points: Point[]): { t: number; label: string }[] {
  if (!points.length) return [];
  const first = points[0].t;
  const last = points[points.length - 1].t;
  const months = last - first > 62 * DAY;
  const fmt = (t: number) =>
    new Date(t).toLocaleDateString(tr().locale, months ? { month: 'short' } : { day: 'numeric', month: 'short' });
  const picks = points.length === 1 ? [first] : last - first < 2 * DAY ? [first, last] : [first, (first + last) / 2, last];
  const out: { t: number; label: string }[] = [];
  for (const t of picks) {
    const label = fmt(t);
    if (!out.some((o) => o.label === label)) out.push({ t, label });
  }
  return out;
}

export function Chart({
  points,
  format,
  describe,
}: {
  points: Point[];
  /** Text of a value on the axis. */
  format: (v: number) => string;
  /** Sentence for screen readers. */
  describe: string;
}) {
  const [width, setWidth] = useState(0);
  const plotW = Math.max(0, width - LEFT - RIGHT);
  const plotH = HEIGHT - TOP - BOTTOM;

  let content = null;
  if (width > 0 && points.length) {
    const scale = valueScale(points.map((p) => p.v));
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const x = (t: number) => (t1 === t0 ? LEFT + plotW / 2 : LEFT + ((t - t0) / (t1 - t0)) * plotW);
    const y = (v: number) => TOP + ((scale.max - v) / (scale.max - scale.min)) * plotH;
    const lastPoint = points[points.length - 1];
    content = (
      <Svg width={width} height={HEIGHT}>
        {scale.ticks.map((v, i) => (
          <Line key={`g${i}`} x1={LEFT - 4} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke={Colors.border} strokeWidth={1} />
        ))}
        {scale.ticks.map((v, i) => (
          <SvgText key={`l${i}`} x={0} y={y(v) + 4} fill={Colors.textMuted} fontSize={11} fontFamily={Fonts.text}>
            {format(v)}
          </SvgText>
        ))}
        {points.length > 1 ? (
          <Polyline
            points={points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')}
            fill="none"
            stroke={Colors.accent}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        {points.length <= 24
          ? points.slice(0, -1).map((p, i) => <Circle key={`p${i}`} cx={x(p.t)} cy={y(p.v)} r={2.5} fill={Colors.accent} />)
          : null}
        <Circle cx={x(lastPoint.t)} cy={y(lastPoint.v)} r={4.5} fill={Colors.accent} />
        {dateLabels(points).map((d, i, all) => (
          <SvgText
            key={`d${i}`}
            x={x(d.t)}
            y={HEIGHT - 6}
            fill={Colors.textMuted}
            fontSize={11} fontFamily={Fonts.text}
            textAnchor={all.length === 1 ? 'middle' : i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'}>
            {d.label}
          </SvgText>
        ))}
      </Svg>
    );
  }

  return (
    <View
      style={styles.box}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width) - 26)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={describe}>
      <View style={{ height: HEIGHT }}>{content}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    paddingTop: 14,
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
});
