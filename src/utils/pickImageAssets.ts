import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

interface PickImageAssetsOptions {
  source: 'library' | 'camera';
  deniedMessage: string;
  picker: ImagePicker.ImagePickerOptions;
}

/** null — нет доступа или пользователь закрыл выбор. Иначе выбранные файлы. */
export async function pickImageAssets({
  source,
  deniedMessage,
  picker,
}: PickImageAssetsOptions): Promise<ImagePicker.ImagePickerAsset[] | null> {
  try {
    const permission =
      source === 'library'
        ? await ImagePicker.requestMediaLibraryPermissionsAsync()
        : await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Нет доступа', deniedMessage);
      return null;
    }

    const result =
      source === 'library'
        ? await ImagePicker.launchImageLibraryAsync(picker)
        : await ImagePicker.launchCameraAsync(picker);
    if (result.canceled || result.assets.length === 0) {
      return null;
    }
    return result.assets;
  } catch {
    Alert.alert('Ошибка', 'Не удалось выбрать файл');
    return null;
  }
}
