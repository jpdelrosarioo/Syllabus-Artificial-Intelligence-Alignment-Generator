import React from 'react';
import { Composition, continueRender, delayRender, staticFile } from 'remotion';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { Promo } from './Promo.jsx';
import { CheckerPreview, GeneratorPreview } from './FeaturePreview.jsx';
import { PromoTeaser, PromoV2 } from './v2/PromoV2.jsx';
import { fullLength, teaserLength } from './v2/cuts.mjs';
import voV2 from './v2/vo.json';

// v2: the story cut in the app's design language, in three frames from one layout
const V2_FRAMES = Math.ceil(fullLength(voV2) * 30);
const TEASER_FRAMES = Math.ceil(teaserLength(voV2) * 30);

const FPS = 30;
const TAIL = 0.4; // seconds the outro holds after the voiceover ends (keeps the promo under 45 s)

// Geist, the typeface the SyllBase app itself uses (geist package, OFL; licence in public/fonts).
const fontHandle = delayRender('Loading Geist');
new FontFace('Geist', `url(${staticFile('fonts/Geist.woff2')}) format('woff2')`, { weight: '100 900' })
  .load()
  .then((font) => { document.fonts.add(font); continueRender(fontHandle); })
  .catch((err) => { console.error(err); continueRender(fontHandle); });

export const Root = () => (
  <>
  <Composition id="SyllBasePromoV2" component={PromoV2} fps={FPS} width={1920} height={1080} durationInFrames={V2_FRAMES} />
  <Composition id="SyllBasePromoV2Feed" component={PromoV2} fps={FPS} width={1080} height={1350} durationInFrames={V2_FRAMES} />
  <Composition id="SyllBasePromoV2Vertical" component={PromoV2} fps={FPS} width={1080} height={1920} durationInFrames={V2_FRAMES} />
  <Composition id="SyllBaseTeaserVertical" component={PromoTeaser} fps={FPS} width={1080} height={1920} durationInFrames={TEASER_FRAMES} />
  <Composition id="CheckerPreview" component={CheckerPreview} fps={FPS} width={1920} height={1080} durationInFrames={FPS * 7} />
  <Composition id="GeneratorPreview" component={GeneratorPreview} fps={FPS} width={1920} height={1080} durationInFrames={FPS * 6} />
  <Composition
    id="SyllBasePromo"
    component={Promo}
    fps={FPS}
    width={1920}
    height={1080}
    durationInFrames={FPS * 40}
    calculateMetadata={async () => {
      const seconds = await getAudioDurationInSeconds(staticFile('voiceover.mp3'));
      return { durationInFrames: Math.ceil((seconds + TAIL) * FPS) };
    }}
  />
  </>
);
