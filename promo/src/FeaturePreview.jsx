import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { CheckerFeature, GeneratorFeature } from './app-ui/Features.jsx';

// Full-frame previews of the two rebuilt features, for checking them against the app (not part of the promo render).
export const CheckerPreview = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return <AbsoluteFill><CheckerFeature time={f / fps} /></AbsoluteFill>; };
export const GeneratorPreview = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return <AbsoluteFill><GeneratorFeature time={f / fps} /></AbsoluteFill>; };
