import { router } from 'expo-router';

import { withLanguage } from '@/i18n';
import { ProgressView } from '@/history/progress-view';

function ProgressScreen() {
  return <ProgressView onOpenExercise={(id) => router.push({ pathname: '/exercise-progress', params: { id } })} />;
}

export default withLanguage(ProgressScreen);
