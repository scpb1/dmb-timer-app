import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DraftEnvelopeArt, SealedEnvelopeArt, darken, isLightColor, mix, opaqueOn } from '@/components/diary/envelopeArt';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface EnvelopeCardProps {
  title: string;
  isSealed: boolean;
  onPress: () => void;
}

/** Конверт письма: закрытый с печатью или открытый черновик. */
export const EnvelopeCard = memo(function EnvelopeCard({ title, isSealed, onPress }: EnvelopeCardProps) {
  const theme = useAppTheme();
  const base = opaqueOn(theme.overlay.fill, theme.background.mid);
  const lightScene = isLightColor(theme.background.mid);
  const lift = lightScene ? '#FFFFFF' : opaqueOn(theme.text.primary, theme.background.mid);
  const fill = mix(base, lift, lightScene ? 0.78 : 0.22);
  const paper = mix(base, lift, lightScene ? 1 : 0.58);
  const interior = darken(fill, lightScene ? 0.04 : 0.07);
  const stroke = theme.overlay.border;
  const paperStroke = mix(opaqueOn(stroke, paper), paper, lightScene ? 0.32 : 0.18);
  const ink = theme.text.primary;
  const seal = darken(fill, 0.22);
  const status = isSealed ? 'Запечатано до дембеля' : 'Черновик';
  const art = { fill, interior, paper, paperStroke, stroke, ink, seal };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${status}`}
      style={[styles.card, isSealed ? styles.sealed : styles.draft]}
    >
      {isSealed ? <SealedEnvelopeArt {...art} /> : <DraftEnvelopeArt {...art} />}
      <View pointerEvents="none" style={isSealed ? styles.sealedLabel : styles.draftLabel}>
        <Text style={[styles.title, { color: ink }]}>{title}</Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  sealed: {
    aspectRatio: 2 / 1,
  },
  draft: {
    aspectRatio: 320 / 258,
  },
  sealedLabel: {
    position: 'absolute',
    top: 0,
    left: '12%',
    width: '76%',
    paddingTop: 12,
    alignItems: 'center',
  },
  draftLabel: {
    position: 'absolute',
    top: 0,
    left: '13%',
    width: '74%',
    marginTop: '24%',
    alignItems: 'center',
  },
  title: {
    width: '100%',
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 13,
    lineHeight: 17,
    textAlign: 'center',
  },
});
