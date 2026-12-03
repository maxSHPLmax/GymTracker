import { router } from 'expo-router';

import { HomeView } from '@/workout/home-view';

export default function HomeScreen() {
  return (
    <HomeView
      onOpenWorkout={(id) => router.push({ pathname: '/workout', params: { id } })}
      onOpenVisit={(id) => router.push({ pathname: '/visit', params: { id } })}
      onOpenAccount={() => router.push('/account')}
    />
  );
}
