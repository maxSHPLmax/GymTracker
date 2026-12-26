import { router } from 'expo-router';

import { withLanguage } from '@/i18n';
import { LibraryView } from '@/library/library-view';

function ExercisesScreen() {
  return (
    <LibraryView
      onOpen={(id) => router.push({ pathname: '/exercise', params: { id } })}
      onNew={() => router.push('/exercise')}
    />
  );
}

export default withLanguage(ExercisesScreen);
