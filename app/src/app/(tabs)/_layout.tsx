import { Tabs } from 'expo-router';

import { TabIcon, TabIconName } from '@/components/tab-icon';
import { Colors, Fonts } from '@/constants/theme';

const TABS: { name: string; title: string; icon: TabIconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'plan', title: 'Plan', icon: 'plan' },
  { name: 'history', title: 'History', icon: 'history' },
  { name: 'exercises', title: 'Exercises', icon: 'exercises' },
  { name: 'progress', title: 'Progress', icon: 'progress' },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: { backgroundColor: '#12151A', borderTopColor: Colors.border, height: 68, paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 11, fontFamily: Fonts.text },
        sceneStyle: { backgroundColor: Colors.background },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color }) => <TabIcon name={t.icon} color={color} /> }}
        />
      ))}
    </Tabs>
  );
}
