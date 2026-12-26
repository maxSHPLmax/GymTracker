import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { ExerciseView } from '@/library/exercise-view';
import { leavePendingPick } from '@/library/parts';

/** Exercise page (`id`) or a new exercise; `pick=1` when opened from the Add exercise picker. */
function ExerciseScreen() {
  const { id, pick } = useLocalSearchParams<{ id?: string; pick?: string }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <ExerciseView
      exerciseId={id}
      onBack={back}
      onCreated={(created) => {
        if (pick) {
          leavePendingPick(created);
          back();
        } else {
          router.replace({ pathname: '/exercise', params: { id: created } });
        }
      }}
    />
  );
}

export default withLanguage(ExerciseScreen);
