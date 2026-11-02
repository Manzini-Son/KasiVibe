import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';

interface VideoAttachmentProps {
  uri: string;
  style: StyleProp<ViewStyle>;
}

export const VideoAttachment: React.FC<VideoAttachmentProps> = ({ uri, style }) => {
  const player = useVideoPlayer(uri);

  return (
    <VideoView
      style={style}
      player={player}
      nativeControls
      contentFit="cover"
    />
  );
};
