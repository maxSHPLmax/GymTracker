import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { PickerView } from '@/library/picker-view';
import { addPlanExercise, Weekday } from '@/plan/plan';
import { useStore } from '@/store/context';
import { addExercise } from '@/workout/workouts';

/** Adds to a workout (`workoutId`) or to a day of the plan (`weekday`, 1 = Monday). */
function AddExerciseScreen() {
  const store = useStore();
  const { workoutId, weekday } = useLocalSearchParams<{ workoutId?: string; weekday?: string }>();
  const day = Number(weekday) as Weekday;
  const fallback = () =>
    workoutId
      ? router.replace({ pathname: '/workout', params: { id: workoutId } })
      : router.replace({ pathname: '/plan-day', params: { weekday: String(day) } });
  const close = () => (router.canGoBack() ? router.back() : fallback());
  const pick = (exerciseId: string) =>
    workoutId ? addExercise(store, workoutId, exerciseId) : addPlanExercise(store, day, exerciseId);
  return (
    <PickerView
      onPick={pick}
      onClose={close}
      onNew={() => router.push({ pathname: '/exercise', params: { pick: '1' } })}
      workoutId={workoutId}
    />
  );
}

export default withLanguage(AddExerciseScreen);
