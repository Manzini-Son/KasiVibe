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

function takePhotoWithWebCamera(): Promise<PickMediaResult> {
  if (typeof document === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(
      new Error('Camera access is unavailable. Use a secure browser connection or choose a photo.')
    );
  }

  return new Promise((resolve, reject) => {
    const overlay = document.createElement('div');
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      background: 'rgba(0, 0, 0, 0.8)',
    });

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'web-camera-title');
    Object.assign(dialog.style, {
      boxSizing: 'border-box',
      width: 'min(100%, 640px)',
      maxHeight: '100%',
      overflow: 'auto',
      padding: '20px',
      borderRadius: '12px',
      background: '#111',
      color: '#fff',
      fontFamily: 'sans-serif',
    });

    const title = document.createElement('h2');
    title.id = 'web-camera-title';
    title.textContent = 'Take a photo';
    Object.assign(title.style, { margin: '0 0 12px', fontSize: '20px' });

    const video = document.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-label', 'Live camera preview');
    Object.assign(video.style, {
      display: 'block',
      width: '100%',
      maxHeight: '65vh',
      background: '#000',
      objectFit: 'contain',
    });

    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Allow camera access to continue.';
    Object.assign(status.style, { minHeight: '1.2em', margin: '12px 0' });

    const buttons = document.createElement('div');
    Object.assign(buttons.style, {
      display: 'flex',
      justifyContent: 'flex-end',
      gap: '8px',
    });

    const makeButton = (text: string) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      Object.assign(button.style, {
        minHeight: '44px',
        padding: '8px 16px',
        border: '0',
        borderRadius: '6px',
        fontSize: '16px',
        cursor: 'pointer',
      });
      return button;
    };

    const cancelButton = makeButton('Cancel');
    const captureButton = makeButton('Take photo');
    captureButton.disabled = true;
    captureButton.style.background = '#00d1d1';
    buttons.append(cancelButton, captureButton);
    dialog.append(title, video, status, buttons);
    overlay.append(dialog);
    document.body.append(overlay);

    let stream: MediaStream | null = null;
    let isClosed = false;

    const cleanup = () => {
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      overlay.remove();
      document.removeEventListener('keydown', handleKeyDown);
    };

    const cancel = () => {
      if (isClosed) return;
      isClosed = true;
      cleanup();
      resolve({ cancelled: true });
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel();
    };

    cancelButton.addEventListener('click', cancel);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) cancel();
    });
    document.addEventListener('keydown', handleKeyDown);

    void navigator.mediaDevices
      .getUserMedia({ audio: false, video: true })
      .then((cameraStream) => {
        if (isClosed) {
          cameraStream.getTracks().forEach((track) => track.stop());
          return;
        }

        stream = cameraStream;
        video.srcObject = cameraStream;
        void video.play().then(() => {
          captureButton.disabled = false;
          status.textContent = '';
        }).catch((error: unknown) => {
          status.textContent = 'Could not start the camera preview. Check browser permissions and try again.';
          console.error('Could not start web camera preview.', error);
        });
      })
      .catch((error: unknown) => {
        if (isClosed) return;
        isClosed = true;
        cleanup();
        reject(error);
      });

    captureButton.addEventListener('click', () => {
      if (isClosed || !video.videoWidth || !video.videoHeight) return;

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) {
        status.textContent = 'Could not capture the photo. Please try again.';
        return;
      }

      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (isClosed) return;
        if (!blob) {
          status.textContent = 'Could not capture the photo. Please try again.';
          return;
        }

        isClosed = true;
        cleanup();
        resolve({
          cancelled: false,
          uri: URL.createObjectURL(blob),
          type: 'image',
          fileName: `camera-${Date.now()}.jpg`,
          mimeType: blob.type || 'image/jpeg',
          fileSize: blob.size,
        });
      }, 'image/jpeg', 0.85);
    });
  });
}

/**
 * Request camera permission and take a photo using the device camera.
 */
export async function takePhotoWithCamera(): Promise<PickMediaResult> {
  try {
    if (Platform.OS === 'web') {
      return await takePhotoWithWebCamera();
    }

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Camera Permission Required',
        'Please allow camera access in your settings to snap profile photos and post pictures.'
      );
      return { cancelled: true };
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
