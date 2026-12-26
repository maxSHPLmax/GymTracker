import { router } from 'expo-router';

import { withLanguage } from '@/i18n';
import { HomeView } from '@/workout/home-view';

function HomeScreen() {
  return (
    <HomeView
      onOpenWorkout={(id) => router.push({ pathname: '/workout', params: { id } })}
      onOpenVisit={(id) => router.push({ pathname: '/visit', params: { id } })}
      onOpenAccount={() => router.push('/account')}
    />
  );
}

export default withLanguage(HomeScreen);
