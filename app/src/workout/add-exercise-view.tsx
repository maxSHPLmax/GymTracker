/**
 * Minimal Add exercise (U1): search the store, or create a new exercise by name. The library is U3.
 * Used for a workout and for a day of the plan (U6); the caller decides where the pick goes.
 */
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Radius, Spacing, Type } from '@/constants/theme';
import { notifyChange, useStore, useStoreQuery } from '@/store/context';

import { createExercise, searchExercises } from './workouts';

export interface AddExerciseViewProps {
  /** Adds the picked exercise where it belongs (workout or plan day). */
  onPick: (exerciseId: string) => Promise<unknown>;
  onClose: () => void;
}

export function AddExerciseView({ onPick, onClose }: AddExerciseViewProps) {
  const store = useStore();
  const [text, setText] = useState('');
  const results = useStoreQuery((s) => searchExercises(s, text), text) ?? [];
  const exact = results.some((e) => e.name.toLowerCase() === text.trim().toLowerCase());

  const pick = async (exerciseId: string) => {
    await onPick(exerciseId);
    notifyChange();
    onClose();
  };
  const create = async () => {
    const e = await createExercise(store, text);
    await pick(e.id);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text style={Type.title}>Add exercise</Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Search exercises"
        placeholderTextColor={Colors.textMuted}
        style={styles.search}
        autoFocus
        accessibilityLabel="Search exercises"
        returnKeyType="search"
      />
      {text.trim() && !exact ? (
        <Pressable onPress={create} style={styles.create} accessibilityRole="button">
          <Text style={styles.createText}>+ Create “{text.trim()}”</Text>
        </Pressable>
      ) : null}
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item.id)} style={styles.item} accessibilityRole="button">
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={Type.caption}>{item.muscle_group ?? (item.is_custom ? 'Own exercise' : '')}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancel: { padding: Spacing.sm },
  cancelText: { color: Colors.accent, fontSize: 15, fontWeight: '600', fontFamily: Fonts.text },
  search: {
    marginHorizontal: Spacing.xl,
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    paddingHorizontal: Spacing.lg,
    fontSize: 15,
    fontFamily: Fonts.text,
  },
  create: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.md,
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createText: { color: Colors.accent, fontWeight: '600', fontSize: 15, fontFamily: Fonts.text },
  list: { padding: Spacing.xl, gap: Spacing.sm },
  item: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    gap: 2,
  },
  itemName: { color: Colors.text, fontSize: 15, fontWeight: '600', fontFamily: Fonts.text },
});
