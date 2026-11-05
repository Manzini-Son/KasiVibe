import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

export interface PickMediaResult {
  cancelled: boolean;
  uri?: string;
  type?: 'image' | 'video';
  duration?: number | null;
  fileName?: string | null;
  mimeType?: string;
  fileSize?: number;
}

/**
 * Request camera permission and take a photo using the device camera.
 */
export async function takePhotoWithCamera(): Promise<PickMediaResult> {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Please allow camera access in your settings to snap profile photos and post pictures.'
        );
        return { cancelled: true };
      }
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.back,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { cancelled: true };
    }

    const asset = result.assets[0];
    return {
      cancelled: false,
      uri: asset.uri,
      type: 'image',
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    };
  } catch (err: any) {
    Alert.alert('Camera Error', err?.message || 'Could not open camera.');
    return { cancelled: true };
  }
}

/**
 * Request library permission and pick a photo from device gallery.
 */
export async function pickImageFromGallery(aspectSquare = true): Promise<PickMediaResult> {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Gallery Permission Required',
          'Please allow photos access in your settings to select pictures.'
        );
        return { cancelled: true };
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: aspectSquare,
      aspect: aspectSquare ? [1, 1] : undefined,
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { cancelled: true };
    }

    const asset = result.assets[0];
    return {
      cancelled: false,
      uri: asset.uri,
      type: 'image',
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    };
  } catch (err: any) {
    Alert.alert('Gallery Error', err?.message || 'Could not access gallery.');
    return { cancelled: true };
  }
}

/**
 * Pick a video from gallery or record a video with camera.
 */
export async function pickVideoFromGallery(): Promise<PickMediaResult> {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Gallery Permission Required',
          'Please allow media access in your settings to select videos.'
        );
        return { cancelled: true };
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { cancelled: true };
    }

    const asset = result.assets[0];
    return {
      cancelled: false,
      uri: asset.uri,
      type: 'video',
      duration: asset.duration,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    };
  } catch (err: any) {
    Alert.alert('Video Gallery Error', err?.message || 'Could not access videos.');
    return { cancelled: true };
  }
}

/**
 * Record a video directly with device camera.
 */
export async function recordVideoWithCamera(): Promise<PickMediaResult> {
  try {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Please allow camera access in your settings to record video.'
        );
        return { cancelled: true };
      }
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['videos'],
      cameraType: ImagePicker.CameraType.back,
      allowsEditing: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { cancelled: true };
    }

    const asset = result.assets[0];
    return {
      cancelled: false,
      uri: asset.uri,
      type: 'video',
      duration: asset.duration,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    };
  } catch (err: any) {
    Alert.alert('Camera Error', err?.message || 'Could not record video.');
    return { cancelled: true };
  }
}
