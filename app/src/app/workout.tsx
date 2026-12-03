import { router, useLocalSearchParams } from 'expo-router';

import { WorkoutView } from '@/workout/workout-view';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const home = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <WorkoutView
      workoutId={id}
      onClose={home}
      onDone={home}
      onAddExercise={() => router.push({ pathname: '/add-exercise', params: { workoutId: id } })}
    />
  );
}
