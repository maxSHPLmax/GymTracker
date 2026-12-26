import { Tabs } from 'expo-router';

import { TabIcon, TabIconName } from '@/components/tab-icon';
import { Colors, Fonts } from '@/constants/theme';
import { useT, type Dict } from '@/i18n';

const TABS: { name: string; title: keyof Dict['tabs']; icon: TabIconName }[] = [
  { name: 'index', title: 'home', icon: 'home' },
  { name: 'plan', title: 'plan', icon: 'plan' },
  { name: 'history', title: 'history', icon: 'history' },
  { name: 'exercises', title: 'exercises', icon: 'exercises' },
  { name: 'progress', title: 'progress', icon: 'progress' },
];

export default function TabLayout() {
  const { tabs } = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: { backgroundColor: '#12151A', borderTopColor: Colors.border, height: 68, paddingTop: 8 },
        // Lets the label use the tab's own padding: "Упражнения" needs it on a 360 px screen.
        tabBarLabelStyle: { fontSize: 11, fontFamily: Fonts.text, maxWidth: '120%' },
        sceneStyle: { backgroundColor: Colors.background },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tabs[tab.title], tabBarIcon: ({ color }) => <TabIcon name={tab.icon} color={color} /> }}
        />
      ))}
    </Tabs>
  );
}
