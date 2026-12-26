/**
 * Edit a planned day (mock v2/Plan.html, screen B): workout or rest day, name, exercises in order,
 * target sets. Every edit is written at once; there is no save button.
 */
import { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CardioFields, CardioHeader } from "@/cardio/cardio-fields";
import { confirm } from "@/components/confirm";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  CloseIcon,
  MoreIcon,
} from "@/components/icons";
import { exerciseName, useT } from "@/i18n";
import { Colors, Fonts, Radius, Spacing } from "@/constants/theme";
import { notifyChange, useStore, useStoreQuery } from "@/store/context";
import { kindOf, type ExerciseKind } from "@/library/library";
import {
  formatMinSec,
  formatWeight,
  parseDuration,
  parseReps,
  parseWeight,
} from "@/workout/format";

import {
  PlanBlock,
  PlanSet,
  Weekday,
  addPlanSet,
  loadPlanDay,
  movePlanExercise,
  removePlanExercise,
  removePlanSet,
  renamePlanDay,
  setRestDay,
  updatePlanSet,
} from "./plan";

export interface PlanDayViewProps {
  weekday: Weekday;
  onBack: () => void;
  onAddExercise: () => void;
}

export function PlanDayView({
  weekday,
  onBack,
  onAddExercise,
}: PlanDayViewProps) {
  const store = useStore();
  const t = useT();
  const tree = useStoreQuery((s) => loadPlanDay(s, weekday), String(weekday));
  const rest = !tree?.day || !!tree.day.is_rest;

  const setRest = async (value: boolean) => {
    await setRestDay(store, weekday, value);
    notifyChange();
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.iconButton}
          accessibilityLabel={t.plan.back}
          accessibilityRole="button"
        >
          <ChevronLeftIcon color={Colors.textSoft} />
        </Pressable>
        <Text style={styles.headerTitle} accessibilityRole="header">
          {t.weekdays[weekday - 1]}
        </Text>
        <View style={styles.iconSpace} />
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.segment} accessibilityRole="radiogroup">
          {[false, true].map((value) => {
            const on = tree !== undefined && rest === value;
            return (
              <Pressable
                key={String(value)}
                onPress={() => setRest(value)}
                style={[styles.segmentItem, on && styles.segmentOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <Text style={[styles.segmentText, on && styles.segmentTextOn]}>
                  {value ? t.plan.restDay : t.plan.workoutDay}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tree === undefined ? null : rest ? (
          <Text style={styles.note}>
            {tree.exercises.length ? t.plan.restKept : t.plan.restEmpty}
          </Text>
        ) : (
          <>
            <NameInput
              key={tree.day?.name ?? ""}
              value={tree.day?.name ?? ""}
              onCommit={async (name) => {
                await renamePlanDay(store, weekday, name);
                notifyChange();
              }}
            />
            {tree.exercises.map((block, i) => (
              <PlanExerciseCard
                key={block.item.id}
                block={block}
                first={i === 0}
                last={i === tree.exercises.length - 1}
              />
            ))}
            <Pressable
              onPress={onAddExercise}
              style={styles.addExercise}
              accessibilityRole="button"
            >
              <Text style={styles.addExerciseText}>{t.addExercise}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function NameInput({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (name: string) => void;
}) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={() => text !== value && onCommit(text)}
      onBlur={() => text !== value && onCommit(text)}
      placeholder={t.workoutName}
      placeholderTextColor={Colors.textMuted}
      style={styles.name}
      accessibilityLabel={t.workoutNameLabel}
      returnKeyType="done"
    />
  );
}

function PlanExerciseCard({
  block,
  first,
  last,
}: {
  block: PlanBlock;
  first: boolean;
  last: boolean;
}) {
  const store = useStore();
  const t = useT();
  const name = exerciseName(block.exercise);
  const kind = kindOf(block.exercise);
  let working = 0;

  const move = async (step: -1 | 1) => {
    await movePlanExercise(store, block.item.id, step);
    notifyChange();
  };
  const remove = async () => {
    if (
      !(await confirm(
        t.workout.removeTitle(name),
        t.plan.removeText,
        t.remove,
        true,
      ))
    )
      return;
    await removePlanExercise(store, block.item.id);
    notifyChange();
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.exerciseName}>{name}</Text>
        <View style={styles.cardActions}>
          <Pressable
            onPress={() => move(-1)}
            disabled={first}
            style={[styles.small, first && styles.disabled]}
            accessibilityLabel={t.plan.moveUp(name)}
            accessibilityRole="button"
          >
            <ArrowUpIcon color={Colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => move(1)}
            disabled={last}
            style={[styles.small, last && styles.disabled]}
            accessibilityLabel={t.plan.moveDown(name)}
            accessibilityRole="button"
          >
            <ArrowDownIcon color={Colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={remove}
            style={styles.small}
            accessibilityLabel={t.workout.removeLabel(name)}
            accessibilityRole="button"
          >
            <MoreIcon color={Colors.textMuted} />
          </Pressable>
        </View>
      </View>
      {kind === "cardio" ? (
        <View style={styles.grid}>
          <Text style={[styles.head, styles.colSet]}>{t.workout.head.set}</Text>
          <CardioHeader equipment={block.exercise.equipment} />
          <View style={styles.colX} />
        </View>
      ) : (
      <View style={styles.grid}>
        <Text style={[styles.head, styles.colSet]}>{t.workout.head.set}</Text>
        {kind === "weight_reps" ? (
          <Text style={[styles.head, styles.colKg]}>{t.plan.targetKg}</Text>
        ) : null}
        <Text style={[styles.head, styles.colReps]}>
          {kind === "time" ? t.plan.targetTime : t.workout.head.reps}
        </Text>
        <View style={styles.colX} />
      </View>
      )}
      {block.sets.map((s) => {
        const label = s.set_type === "warm_up" ? t.warmUpMark : String(++working);
        if (kind === "cardio") {
          return (
            <PlanCardioRow
              key={s.id}
              set={s}
              equipment={block.exercise.equipment}
              label={label}
              exercise={name}
            />
          );
        }
        return (
          <PlanSetRow
            key={s.id}
            set={s}
            kind={kind}
            label={label}
            exercise={name}
          />
        );
      })}
      <Pressable
        onPress={async () => {
          await addPlanSet(store, block.item.id);
          notifyChange();
        }}
        style={styles.addSet}
        accessibilityRole="button"
        accessibilityLabel={t.plan.addSetTo(name)}
      >
        <Text style={styles.addSetText}>{t.addSet}</Text>
      </Pressable>
    </View>
  );
}

function PlanSetRow({
  set,
  kind,
  label,
  exercise,
}: {
  set: PlanSet;
  /** U3: reps-only exercises have no kg field; timed ones a target time instead of reps. */
  kind: ExerciseKind;
  label: string;
  exercise: string;
}) {
  const store = useStore();
  const [kg, setKg] = useState(
    set.weight_kg === null ? "" : formatWeight(set.weight_kg),
  );
  const [reps, setReps] = useState(set.reps === null ? "" : String(set.reps));
  const [time, setTime] = useState(
    set.duration_s === null ? "" : formatMinSec(set.duration_s),
  );
  const write = async (patch: Parameters<typeof updatePlanSet>[2]) => {
    await updatePlanSet(store, set.id, patch);
    notifyChange();
  };
  const t = useT();
  const a11y = t.plan.set(exercise, label);

  return (
    <View style={[styles.grid, styles.row]}>
      <Pressable
        style={styles.colSet}
        onPress={() =>
          write({ set_type: set.set_type === "warm_up" ? "normal" : "warm_up" })
        }
        accessibilityLabel={a11y}
        accessibilityHint={t.plan.hintWarmUp}
      >
        <Text
          style={[styles.setLabel, set.set_type === "warm_up" && styles.warmUp]}
        >
          {label}
        </Text>
      </Pressable>
      {kind === "weight_reps" ? (
      <View style={styles.colKg}>
        <TextInput
          value={kg}
          onChangeText={(typed) => {
            setKg(typed);
            const v = parseWeight(typed);
            if (v !== undefined) write({ weight_kg: v });
          }}
          placeholder={t.bw}
          placeholderTextColor={Colors.textFaint}
          keyboardType={
            Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric"
          }
          inputMode="decimal"
          style={styles.cell}
          accessibilityLabel={`${a11y} ${t.field.kg}`}
          selectTextOnFocus
        />
      </View>
      ) : null}
      <View style={styles.colReps}>
        {kind === "time" ? (
          <TextInput
            value={time}
            onChangeText={(typed) => {
              setTime(typed);
              const v = parseDuration(typed);
              if (v !== undefined) write({ duration_s: v });
            }}
            placeholder="0:00"
            placeholderTextColor={Colors.textFaint}
            keyboardType={
              Platform.OS === "ios" ? "numbers-and-punctuation" : "default"
            }
            style={styles.cell}
            accessibilityLabel={`${a11y} ${t.field.time}`}
            selectTextOnFocus
          />
        ) : (
        <TextInput
          value={reps}
          onChangeText={(typed) => {
            setReps(typed);
            const v = parseReps(typed);
            if (v !== undefined) write({ reps: v });
          }}
          placeholderTextColor={Colors.textFaint}
          keyboardType="number-pad"
          inputMode="numeric"
          style={styles.cell}
          accessibilityLabel={`${a11y} ${t.field.reps}`}
          selectTextOnFocus
        />
        )}
      </View>
      <Pressable
        onPress={async () => {
          await removePlanSet(store, set.id);
          notifyChange();
        }}
        style={[styles.colX, styles.remove]}
        accessibilityLabel={t.plan.removeSet(a11y)}
        accessibilityRole="button"
      >
        <CloseIcon color={Colors.textFaint} />
      </Pressable>
    </View>
  );
}

/** U9: a planned cardio set: target time, km, km/h and level or incline. No warm-up. */
function PlanCardioRow({
  set,
  equipment,
  label,
  exercise,
}: {
  set: PlanSet;
  equipment: string | null;
  label: string;
  exercise: string;
}) {
  const store = useStore();
  const t = useT();
  const a11y = t.plan.set(exercise, label);
  return (
    <View style={[styles.grid, styles.row]}>
      <View style={styles.colSet} accessibilityLabel={a11y}>
        <Text style={styles.setLabel}>{label}</Text>
      </View>
      <CardioFields
        values={set}
        equipment={equipment}
        label={a11y}
        onChange={async (patch) => {
          await updatePlanSet(store, set.id, patch);
          notifyChange();
        }}
      />
      <Pressable
        onPress={async () => {
          await removePlanSet(store, set.id);
          notifyChange();
        }}
        style={[styles.colX, styles.remove]}
        accessibilityLabel={t.plan.removeSet(a11y)}
        accessibilityRole="button"
      >
        <CloseIcon color={Colors.textFaint} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: {
    color: Colors.text,
    fontWeight: "600",
    fontSize: 16,
    fontFamily: Fonts.text,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  iconSpace: { width: 44 },
  body: { padding: Spacing.lg, gap: 14, paddingBottom: 48 },
  segment: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentOn: { backgroundColor: Colors.surfaceRaised },
  segmentText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontFamily: Fonts.text,
  },
  segmentTextOn: { color: Colors.text, fontWeight: "600" },
  note: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    paddingVertical: Spacing.lg,
    fontFamily: Fonts.text,
  },
  name: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    color: Colors.text,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: "700",
    fontFamily: Fonts.text,
  },
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: 14,
    gap: Spacing.sm,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardActions: { flexDirection: "row", gap: 2 },
  exerciseName: {
    color: Colors.text,
    fontWeight: "700",
    fontSize: 16,
    flexShrink: 1,
    fontFamily: Fonts.text,
  },
  small: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.3 },
  grid: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  head: {
    fontSize: 11,
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    fontFamily: Fonts.text,
  },
  colSet: { width: 36 },
  colKg: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  colReps: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  colX: { width: 40 },
  row: { height: 44, paddingLeft: 6 },
  setLabel: {
    fontWeight: "600",
    color: Colors.textSoft,
    fontSize: 15,
    fontFamily: Fonts.text,
  },
  warmUp: { color: "#F5B84B" },
  cell: {
    width: "100%",
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlign: "center",
    fontWeight: "600",
    fontSize: 15,
    color: Colors.text,
    padding: 0,
    fontFamily: Fonts.text,
  },
  remove: { height: 36, alignItems: "center", justifyContent: "center" },
  addSet: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: Colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  addSetText: {
    color: Colors.textSoft,
    fontSize: 14,
    fontWeight: "500",
    fontFamily: Fonts.text,
  },
  addExercise: {
    height: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  addExerciseText: {
    color: Colors.accent,
    fontWeight: "600",
    fontSize: 15,
    fontFamily: Fonts.text,
  },
});
