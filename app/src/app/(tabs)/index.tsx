import { EmptyScreen } from '@/components/empty-screen';

/** Date line as in the mock, e.g. "Wednesday, 2 December". */
function homeDate(d: Date): string {
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const dayMonth = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return `${weekday}, ${dayMonth}`;
}

export default function HomeScreen() {
  return <EmptyScreen caption={homeDate(new Date())} title="Gym" note="Start workout comes in U1." />;
}
