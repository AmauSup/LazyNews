import { StatusBar } from 'expo-status-bar';
import { TodayScreen } from './src/features/today/TodayScreen';

export default function App() {
  return (
    <>
      <TodayScreen />
      <StatusBar style="dark" />
    </>
  );
}
