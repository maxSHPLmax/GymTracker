/**
 * Language row of Settings and its sheet (U13, mock v2/Languages.html, screens 1 and 2). A choice
 * applies at once and syncs; the sheet stays open so the result can be seen.
 */
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { LANGS, useT } from './index';
import { LANGUAGE_NAMES, deviceLang, getLanguageChoice, setLanguageChoice, type LanguageChoice } from './language';

const CHOICES: readonly LanguageChoice[] = ['auto', ...LANGS];

export function LanguageRow() {
  const t = useT();
  const choice = useStoreQuery((s) => getLanguageChoice(s));
  const [open, setOpen] = useState(false);
  const shown = choice === undefined ? ' ' : choice === 'auto' ? t.settings.device : LANGUAGE_NAMES[choice];

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={`${t.settings.language}: ${shown}`}>
        <View style={styles.texts}>
          <Text style={styles.title}>{t.settings.language}</Text>
          <Text style={styles.sub}>{shown}</Text>
        </View>
        <ChevronRightIcon color={Colors.textFaint} />
      </Pressable>
      {open && choice ? <LanguageSheet choice={choice} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function LanguageSheet({ choice, onClose }: { choice: LanguageChoice; onClose: () => void }) {
  const store = useStore();
  const t = useT();
  const pick = async (value: LanguageChoice) => {
    await setLanguageChoice(store, value);
    notifyChange();
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose} accessibilityLabel={t.settings.close} />
      <View style={styles.sheet}>
        <View style={styles.grab} />
        <Text style={styles.sheetTitle} accessibilityRole="header">
          {t.settings.language}
        </Text>
        <View style={styles.options} accessibilityRole="radiogroup">
          {CHOICES.map((c) => {
            const on = c === choice;
            const label = c === 'auto' ? t.settings.device : LANGUAGE_NAMES[c];
            return (
              <Pressable
                key={c}
                onPress={() => pick(c)}
                style={[styles.option, on && styles.optionOn]}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: on }}>
                <View style={styles.texts}>
                  <Text style={styles.optionText}>{label}</Text>
                  {c === 'auto' ? <Text style={styles.sub}>{t.settings.deviceNow(t.settings.names[deviceLang()])}</Text> : null}
                </View>
                <View style={[styles.radio, on && styles.radioOn]} />
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.sub}>{t.settings.note}</Text>
        <Pressable onPress={onClose} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>{t.done}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  texts: { flexShrink: 1, gap: 2 },
  title: { color: Colors.text, fontWeight: '700', fontSize: 15, fontFamily: Fonts.text },
  sub: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.text },
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.surfaceRaised,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    paddingBottom: 28,
    gap: 14,
  },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.borderStrong, alignSelf: 'center' },
  sheetTitle: { color: Colors.text, fontWeight: '700', fontSize: 18, fontFamily: Fonts.text },
  options: { gap: Spacing.sm },
  option: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 14,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionOn: { borderColor: Colors.accent },
  optionText: { color: Colors.text, fontSize: 15, fontFamily: Fonts.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.borderStrong },
  radioOn: { borderWidth: 6, borderColor: Colors.accent },
  done: { height: 50, borderRadius: Radius.lg, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: Colors.onAccent, fontWeight: '700', fontSize: 17, fontFamily: Fonts.text },
});
