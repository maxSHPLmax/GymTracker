import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { ExerciseProgressView } from '@/history/exercise-progress-view';

function ExerciseProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseProgressView exerciseId={id} onBack={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />;
}

export default withLanguage(ExerciseProgressScreen);
