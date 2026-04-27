import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { OptionLeg } from '../types';
import { payoffCurve, findBreakevens, maxProfitLoss } from '../lib/optionsMath';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  legs: OptionLeg[];
  underlyingPrice: number;
  width?: number;
  height?: number;
}

export default function PayoffDiagram({ legs, underlyingPrice, width = 340, height = 200 }: Props) {
  const { colors } = useTheme();
  const padding = { top: 16, right: 16, bottom: 24, left: 36 };

  const { curve, xMin, xMax, yMin, yMax, breakevens, maxProfit, maxLoss } = useMemo(() => {
    const c = payoffCurve(legs, underlyingPrice, 0.4, 80);
    const xs = c.map((p) => p.price);
    const ys = c.map((p) => p.pnl);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    let yMin = Math.min(...ys);
    let yMax = Math.max(...ys);
    if (yMin === yMax) {
      yMin -= 1;
      yMax += 1;
    }
    // pad y
    const yPad = (yMax - yMin) * 0.1;
    return {
      curve: c,
      xMin,
      xMax,
      yMin: yMin - yPad,
      yMax: yMax + yPad,
      breakevens: findBreakevens(legs, underlyingPrice),
      ...maxProfitLoss(legs, underlyingPrice),
    };
  }, [legs, underlyingPrice]);

  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const xScale = (x: number) => padding.left + ((x - xMin) / (xMax - xMin)) * innerW;
  const yScale = (y: number) => padding.top + (1 - (y - yMin) / (yMax - yMin)) * innerH;
  const zeroY = yScale(0);

  // Build two paths: positive and negative segments for color coding
  const positivePath: string[] = [];
  const negativePath: string[] = [];
  curve.forEach((p, i) => {
    const x = xScale(p.price);
    const y = yScale(p.pnl);
    const cmd = i === 0 ? 'M' : 'L';
    if (p.pnl >= 0) {
      positivePath.push(`${cmd}${x},${y}`);
      negativePath.push(`${cmd}${x},${zeroY}`);
    } else {
      positivePath.push(`${cmd}${x},${zeroY}`);
      negativePath.push(`${cmd}${x},${y}`);
    }
  });

  const fmt = (n: number) =>
    n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${n.toFixed(0)}`;

  return (
    <View>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="gainGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.gain} stopOpacity="0.4" />
            <Stop offset="1" stopColor={colors.gain} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="lossGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.loss} stopOpacity="0" />
            <Stop offset="1" stopColor={colors.loss} stopOpacity="0.4" />
          </LinearGradient>
        </Defs>

        {/* Zero line */}
        <Line
          x1={padding.left}
          x2={padding.left + innerW}
          y1={zeroY}
          y2={zeroY}
          stroke={colors.border}
          strokeDasharray="3,3"
          strokeWidth={1}
        />

        {/* Underlying price marker */}
        <Line
          x1={xScale(underlyingPrice)}
          x2={xScale(underlyingPrice)}
          y1={padding.top}
          y2={padding.top + innerH}
          stroke={colors.textTertiary}
          strokeDasharray="2,4"
          strokeWidth={1}
        />

        {/* Profit area fill */}
        <Path
          d={`${positivePath.join(' ')} L${xScale(xMax)},${zeroY} L${xScale(xMin)},${zeroY} Z`}
          fill="url(#gainGrad)"
        />
        {/* Loss area fill */}
        <Path
          d={`${negativePath.join(' ')} L${xScale(xMax)},${zeroY} L${xScale(xMin)},${zeroY} Z`}
          fill="url(#lossGrad)"
        />

        {/* Profit line (green portions) */}
        <Path d={positivePath.join(' ')} stroke={colors.gain} strokeWidth={2} fill="none" />
        {/* Loss line */}
        <Path d={negativePath.join(' ')} stroke={colors.loss} strokeWidth={2} fill="none" />

        {/* Breakeven dots */}
        {breakevens.map((b, i) => (
          <Circle key={i} cx={xScale(b)} cy={zeroY} r={4} fill={colors.warning} />
        ))}
      </Svg>

      <View style={styles.legend}>
        <View style={styles.legendCol}>
          <Text style={[styles.legendLabel, { color: colors.textTertiary }]}>Max Profit</Text>
          <Text style={[styles.legendValue, { color: colors.gain }]}>
            {maxProfit > 1e6 ? 'Unlimited' : fmt(maxProfit)}
          </Text>
        </View>
        <View style={styles.legendCol}>
          <Text style={[styles.legendLabel, { color: colors.textTertiary }]}>Max Loss</Text>
          <Text style={[styles.legendValue, { color: colors.loss }]}>
            {maxLoss < -1e6 ? 'Unlimited' : fmt(maxLoss)}
          </Text>
        </View>
        <View style={styles.legendCol}>
          <Text style={[styles.legendLabel, { color: colors.textTertiary }]}>Breakeven</Text>
          <Text style={[styles.legendValue, { color: colors.warning }]}>
            {breakevens.length === 0
              ? '—'
              : breakevens.map((b) => `$${b.toFixed(2)}`).join(' / ')}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  legendCol: { flex: 1 },
  legendLabel: { fontSize: 11, marginBottom: 4, letterSpacing: 0.5 },
  legendValue: { fontSize: 14, fontWeight: '700' },
});
