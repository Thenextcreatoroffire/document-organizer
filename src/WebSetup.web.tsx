import { Alert, type AlertButton } from 'react-native';

/**
 * В браузере у react-native-web Alert.alert ничего не показывает.
 * Подменяем его на обычные окна браузера: без этого не работали бы удаление и подтверждения.
 */
Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  const list = buttons ?? [];
  const cancel = list.find((b) => b.style === 'cancel');
  const action = list.filter((b) => b !== cancel);
  if (!cancel || !action.length) {
    window.alert(text);
    (action[0] ?? cancel)?.onPress?.();
    return;
  }
  // Из нескольких действий выбираем главное: последнее, как на телефоне
  const main = action[action.length - 1];
  if (window.confirm(text)) main.onPress?.();
  else cancel.onPress?.();
};

export function WebSetup() {
  return null;
}
