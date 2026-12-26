import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { WorkoutView } from '@/workout/workout-view';

function WorkoutScreen() {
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

export default withLanguage(WorkoutScreen);
