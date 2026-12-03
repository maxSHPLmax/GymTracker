import { router } from 'expo-router';

import { LibraryView } from '@/library/library-view';

export default function ExercisesScreen() {
  return (
    <LibraryView
      onOpen={(id) => router.push({ pathname: '/exercise', params: { id } })}
      onNew={() => router.push('/exercise')}
    />
  );
}
