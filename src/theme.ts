import { useColorScheme } from 'react-native';
import { useSettings } from './store';

const light = {
  bg: '#F2F2EF', soft: '#E6E6E2', line: '#D8D8D3', text: '#1D1D1F', dim: '#5F5F66',
  button: '#2A2A2E', onButton: '#F7F7F5', danger: '#B3261E', on: '#2E7D4F', off: '#A9A9A6',
};
const dark: typeof light = {
  bg: '#1D1E22', soft: '#2A2B30', line: '#3B3C43', text: '#ECECEE', dim: '#A9AAB2',
  button: '#E3E3E6', onButton: '#1D1E22', danger: '#FF8A80', on: '#3E9C66', off: '#5A5B63',
};

export type Colors = typeof light;

export function useScheme(): 'light' | 'dark' {
  const system = useColorScheme();
  const { theme } = useSettings();
  return theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : theme;
}

export const useColors = () => (useScheme() === 'dark' ? dark : light);
