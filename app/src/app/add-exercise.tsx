import { router, useLocalSearchParams } from 'expo-router';

import { AddExerciseView } from '@/workout/add-exercise-view';

export default function AddExerciseScreen() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/workout', params: { id: workoutId } }));
  return <AddExerciseView workoutId={workoutId} onClose={close} />;
}
