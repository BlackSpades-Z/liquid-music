import { LiquidScene } from '../../scene/LiquidScene';

export function Visualizer({ onSceneReady }) {
  return (
    <div className="visualizer-stage" aria-hidden="true">
      <LiquidScene onSceneReady={onSceneReady} />
    </div>
  );
}
