import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { useEvent } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Colors } from '../theme/colors';

interface VideoAttachmentProps {
  uri: string;
  style: StyleProp<ViewStyle>;
}

export const VideoAttachment: React.FC<VideoAttachmentProps> = ({ uri, style }) => {
  const player = useVideoPlayer(uri);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  return (
    <View style={[style, styles.container]}>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls={false}
        fullscreenOptions={{ enable: false }}
        allowsPictureInPicture={false}
        playsInline
        contentFit="cover"
      />
      {!isPlaying && (
        <TouchableOpacity
          style={styles.playButton}
          onPress={() => player.play()}
          accessibilityRole="button"
          accessibilityLabel="Play video"
        >
          <Ionicons name="play" size={44} color={Colors.cyanPrimary} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
  },
  playButton: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
